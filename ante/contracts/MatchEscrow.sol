// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

interface IERC20 {
    function balanceOf(address) external view returns (uint256);
    function transfer(address, uint256) external returns (bool);
    function transferFrom(address, address, uint256) external returns (bool);
}

/// Holds both players' stakes for one match, then credits the winner and the house.
///
/// The game server is the referee. It signs a ticket before the match and a result after it. What a dishonest or hacked
/// referee could do is pick the wrong winner. It can't send a stake to anyone but the two players and the house, can't take
/// more than the fee on the ticket, and can't keep a stake: if no result arrives in time, players take their money back.
///
/// NOT AUDITED. It refuses to be created on any network where money is real.
contract MatchEscrow {
    struct Ticket { bytes32 id; address a; address b; uint256 buyIn; uint16 feeBps; uint64 sitBy; uint64 settleBy; }
    struct Seats { bool a; bool b; bool closed; }

    uint16 public constant MAX_FEE_BPS = 500;
    bytes32 private constant DOMAIN = keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 private constant TICKET = keccak256("Ticket(bytes32 id,address a,address b,uint256 buyIn,uint16 feeBps,uint64 sitBy,uint64 settleBy)");
    bytes32 private constant RESULT = keccak256("Result(bytes32 ticket,uint256 payA,uint256 payB)");

    IERC20 public immutable token;
    address public owner;
    address public nextOwner;
    address public referee;
    address public house;
    bool public paused;
    mapping(bytes32 => Seats) public seats;   // by ticket hash
    mapping(address => uint256) public owed;  // ready to withdraw

    event Sat(bytes32 indexed id, address indexed player, uint256 buyIn);
    event Settled(bytes32 indexed id, uint256 payA, uint256 payB, uint256 fee);
    event Refunded(bytes32 indexed id);
    event Withdrawn(address indexed who, uint256 amount);
    event Changed(address referee, address house, bool paused);

    error TestNetworksOnly();
    error NotAllowed();
    error BadTicket();
    error BadSignature();
    error TooLate();
    error TooEarly();
    error Closed();
    error BadPayout();
    error TransferFailed();

    modifier onlyOwner() { if (msg.sender != owner) revert NotAllowed(); _; }

    constructor(IERC20 token_, address referee_, address house_) {
        // Sepolia, Base Sepolia, Polygon Amoy, and a developer's own machine.
        uint256 c = block.chainid;
        if (c != 11155111 && c != 84532 && c != 80002 && c != 31337) revert TestNetworksOnly();
        if (referee_ == address(0) || house_ == address(0)) revert NotAllowed();
        token = token_; owner = msg.sender; referee = referee_; house = house_;
    }

    /// Take your seat and hand over your stake. The ticket names you, so nobody else can take it.
    function sit(Ticket calldata t, bytes calldata sig) external {
        if (paused) revert NotAllowed();
        if (t.a == t.b || t.buyIn == 0 || t.feeBps > MAX_FEE_BPS || t.settleBy <= t.sitBy) revert BadTicket();
        if (block.timestamp > t.sitBy) revert TooLate();
        bytes32 h = ticketHash(t);
        _check(h, sig);
        Seats storage s = seats[h];
        if (s.closed) revert Closed();
        if (msg.sender == t.a && !s.a) s.a = true; else if (msg.sender == t.b && !s.b) s.b = true; else revert NotAllowed();
        emit Sat(t.id, msg.sender, t.buyIn);
        uint256 had = token.balanceOf(address(this));
        _move(abi.encodeCall(IERC20.transferFrom, (msg.sender, address(this), t.buyIn)));
        if (token.balanceOf(address(this)) != had + t.buyIn) revert TransferFailed();
    }

    /// Anyone may deliver the referee's signed result. Whatever isn't paid to the players is the fee, and it has a ceiling.
    function settle(Ticket calldata t, uint256 payA, uint256 payB, bytes calldata sig) external {
        bytes32 h = ticketHash(t);
        Seats storage s = seats[h];
        if (s.closed) revert Closed();
        if (!s.a || !s.b) revert NotAllowed();
        if (block.timestamp > t.settleBy) revert TooLate();
        uint256 pot = 2 * t.buyIn;
        if (payA > pot || payB > pot - payA) revert BadPayout();
        uint256 fee = pot - payA - payB;
        if (fee > pot * t.feeBps / 10_000) revert BadPayout();
        _check(keccak256(abi.encode(RESULT, h, payA, payB)), sig);
        s.closed = true;
        owed[t.a] += payA; owed[t.b] += payB; owed[house] += fee;
        emit Settled(t.id, payA, payB, fee);
    }

    /// No result in time, or the other player never sat down: stakes go back in full. Needs nobody's permission.
    function refund(Ticket calldata t) external {
        bytes32 h = ticketHash(t);
        Seats storage s = seats[h];
        if (s.closed) revert Closed();
        if (!s.a && !s.b) revert NotAllowed();
        if (block.timestamp <= (s.a && s.b ? t.settleBy : t.sitBy)) revert TooEarly();
        s.closed = true;
        if (s.a) owed[t.a] += t.buyIn;
        if (s.b) owed[t.b] += t.buyIn;
        emit Refunded(t.id);
    }

    /// Works even while paused.
    function withdraw() external {
        uint256 n = owed[msg.sender];
        if (n == 0) revert NotAllowed();
        owed[msg.sender] = 0;
        emit Withdrawn(msg.sender, n);
        _move(abi.encodeCall(IERC20.transfer, (msg.sender, n)));
    }

    /// Pausing stops new matches. It never stops a settlement, a refund or a withdrawal.
    function change(address referee_, address house_, bool paused_) external onlyOwner {
        if (referee_ == address(0) || house_ == address(0)) revert NotAllowed();
        referee = referee_; house = house_; paused = paused_;
        emit Changed(referee_, house_, paused_);
    }
    function handOver(address to) external onlyOwner { nextOwner = to; }
    function takeOver() external { if (msg.sender != nextOwner) revert NotAllowed(); owner = msg.sender; nextOwner = address(0); }

    function ticketHash(Ticket calldata t) public pure returns (bytes32) {
        return keccak256(abi.encode(TICKET, t.id, t.a, t.b, t.buyIn, t.feeBps, t.sitBy, t.settleBy));
    }
    function _check(bytes32 structHash, bytes calldata sig) private view {
        if (sig.length != 65) revert BadSignature();
        bytes32 domain = keccak256(abi.encode(DOMAIN, keccak256("Red Ante"), keccak256("1"), block.chainid, address(this)));
        bytes32 r = bytes32(sig[0:32]); bytes32 s = bytes32(sig[32:64]); uint8 v = uint8(sig[64]);
        if (uint256(s) > 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0) revert BadSignature();
        address who = ecrecover(keccak256(abi.encodePacked(hex"1901", domain, structHash)), v, r, s);
        if (who == address(0) || who != referee) revert BadSignature();
    }
    // Some tokens return nothing instead of true.
    function _move(bytes memory data) private {
        (bool sent, bytes memory back) = address(token).call(data);
        if (!sent || address(token).code.length == 0 || (back.length != 0 && !abi.decode(back, (bool)))) revert TransferFailed();
    }
}
