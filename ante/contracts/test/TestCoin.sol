// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

/// A worthless coin for tests. `cut` makes it keep part of each transfer, which the escrow must refuse.
contract TestCoin {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    uint256 public cut;
    function mint(address to, uint256 n) external { balanceOf[to] += n; }
    function setCut(uint256 n) external { cut = n; }
    function approve(address who, uint256 n) external returns (bool) { allowance[msg.sender][who] = n; return true; }
    function transfer(address to, uint256 n) external returns (bool) { _move(msg.sender, to, n); return true; }
    function transferFrom(address from, address to, uint256 n) external returns (bool) { allowance[from][msg.sender] -= n; _move(from, to, n); return true; }
    function _move(address from, address to, uint256 n) private { balanceOf[from] -= n; balanceOf[to] += n - cut; }
}
