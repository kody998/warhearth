// Runs the real compiled contract in a local Ethereum machine. No network, no keys, no money.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const libs = await Promise.all(['solc', 'ethers', '@ethereumjs/vm', '@ethereumjs/common', '@ethereumjs/util'].map(l => import(l))).catch(e => { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; return null; });
const skip = !libs && 'run npm install in ante/contracts first', on = (name, fn) => test(name, { skip }, fn);
let out, setup;
if (libs) {
  const [{ default: solc }, { Interface, Wallet, id, AbiCoder }, { createVM }, { createCustomCommon, Mainnet, Hardfork }, { createAddressFromString, hexToBytes, bytesToHex }] = libs;
  const file = f => ({ content: readFileSync(new URL(f, import.meta.url), 'utf8') });
  out = JSON.parse(solc.compile(JSON.stringify({ language: 'Solidity', sources: { E: file('../MatchEscrow.sol'), C: file('./TestCoin.sol') }, settings: { evmVersion: 'shanghai', optimizer: { enabled: true }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } })));
  assert.deepEqual((out.errors || []).map(e => e.formattedMessage), []);
  const E = out.contracts.E.MatchEscrow, C = out.contracts.C.TestCoin, ei = new Interface(E.abi), ci = new Interface(C.abi), coder = AbiCoder.defaultAbiCoder();

  setup = async (chainId = 31337) => {
    const vm = await createVM({ common: createCustomCommon({ chainId }, Mainnet, { hardfork: Hardfork.Shanghai }) }), w = Object.fromEntries(['owner', 'referee', 'house', 'a', 'b', 'thief'].map(n => [n, new Wallet(id(n))])), x = { w, now: 1000 };
    const run = async (i, from, to, data) => { const r = await vm.evm.runCall({ caller: createAddressFromString(from.address), to: to && createAddressFromString(to), data: hexToBytes(data), gasLimit: 5_000_000n, block: { header: { timestamp: BigInt(x.now), number: 1n, coinbase: createAddressFromString('0x' + '00'.repeat(20)), cliqueSigner: () => createAddressFromString('0x' + '00'.repeat(20)), difficulty: 0n, prevRandao: new Uint8Array(32), gasLimit: 30_000_000n, baseFeePerGas: 0n, getBlobGasPrice: () => 1n } } }); const back = bytesToHex(r.execResult.returnValue); if (r.execResult.exceptionError) throw new Error((back.length >= 10 && i.parseError(back)?.name) || r.execResult.exceptionError.error); return { r, back }; };
    const make = async (i, art, ...args) => (await run(i, w.owner, undefined, '0x' + art.evm.bytecode.object + coder.encode(i.deploy.inputs, args).slice(2))).r.createdAddress.toString();
    x.coin = await make(ci, C); x.escrow = await make(ei, E, x.coin, w.referee.address, w.house.address);
    const caller = (i, to) => new Proxy({}, { get: (_, fn) => async (from, ...args) => [...i.decodeFunctionResult(fn, (await run(i, from, to, i.encodeFunctionData(fn, args))).back)][0] }); x.e = caller(ei, x.escrow); x.c = caller(ci, x.coin);
    x.bal = p => x.c.balanceOf(w.owner, p.address || p); for (const p of [w.a, w.b, w.thief]) { await x.c.mint(w.owner, p.address, 1000n); await x.c.approve(p, x.escrow, 10n ** 9n); }
    const domain = { name: 'Red Ante', version: '1', chainId, verifyingContract: x.escrow }, T = { Ticket: [['id', 'bytes32'], ['a', 'address'], ['b', 'address'], ['buyIn', 'uint256'], ['feeBps', 'uint16'], ['sitBy', 'uint64'], ['settleBy', 'uint64']].map(([name, type]) => ({ name, type })) }, R = { Result: [['ticket', 'bytes32'], ['payA', 'uint256'], ['payB', 'uint256']].map(([name, type]) => ({ name, type })) };
    x.ticket = (o = {}) => ({ id: id('match 1'), a: w.a.address, b: w.b.address, buyIn: 130n, feeBps: 500, sitBy: 2000, settleBy: 9000, ...o }); x.sign = (t, by = w.referee) => by.signTypedData(domain, T, t); x.result = async (t, payA, payB, by = w.referee) => by.signTypedData(domain, R, { ticket: await x.e.ticketHash(w.owner, t), payA, payB });
    x.seat = async t => { const s = await x.sign(t); await x.e.sit(w.a, t, s); await x.e.sit(w.b, t, s); return t; };
    return x;
  };
}

on('a match: both sit, the winner and the house are paid, and the escrow is empty', async () => {
  const x = await setup(), { w, e } = x, t = await x.seat(x.ticket()); assert.equal(await x.bal(x.escrow), 260n); await e.settle(w.thief, t, 175n, 80n, await x.result(t, 175n, 80n));
  for (const p of [w.a, w.b, w.house]) await e.withdraw(p); assert.deepEqual([await x.bal(w.a), await x.bal(w.b), await x.bal(w.house), await x.bal(x.escrow)], [1045n, 950n, 5n, 0n]); await assert.rejects(e.withdraw(w.a), /NotAllowed/);
});
on('it can’t be created where money is real', async () => { for (const c of [1, 8453, 137, 42161, 10, 56]) await assert.rejects(setup(c), /TestNetworksOnly/); for (const c of [11155111, 84532, 80002]) assert.ok((await setup(c)).escrow); });
on('a result counts once, and only if the referee signed exactly it', async () => {
  const x = await setup(), { w, e } = x, t = await x.seat(x.ticket()), sig = await x.result(t, 175n, 80n);
  await assert.rejects(e.settle(w.a, t, 255n, 0n, sig), /BadSignature/); await assert.rejects(e.settle(w.a, t, 175n, 80n, await x.result(t, 175n, 80n, w.thief)), /BadSignature/); await assert.rejects(e.settle(w.a, t, 175n, 80n, '0x' + '00'.repeat(65)), /BadSignature/); await assert.rejects(e.settle(w.a, t, 175n, 80n, sig.slice(0, -2)), /BadSignature/);
  await e.settle(w.a, t, 175n, 80n, sig); await assert.rejects(e.settle(w.a, t, 175n, 80n, sig), /Closed/); x.now = 99999; await assert.rejects(e.refund(w.a, t), /Closed/);
});
on('even the referee can’t take more than the fee, or pay out more than the stakes', async () => {
  const x = await setup(), { w, e } = x, t = await x.seat(x.ticket()); for (const [a, b] of [[0n, 0n], [246n, 0n], [261n, 0n], [200n, 61n], [2n ** 256n - 1n, 2n]]) await assert.rejects(e.settle(w.a, t, a, b, await x.result(t, a, b)), /BadPayout/);
  await e.settle(w.a, t, 247n, 0n, await x.result(t, 247n, 0n)); assert.equal(await e.owed(w.a, w.house.address), 13n); const greedy = x.ticket({ feeBps: 501 }); await assert.rejects(e.sit(w.a, greedy, await x.sign(greedy)), /BadTicket/);
});
on('if no result comes, or nobody sits opposite, everyone gets their stake back', async () => {
  let x = await setup(), { w, e } = x, t = await x.seat(x.ticket()); x.now = 9000; await assert.rejects(e.refund(w.a, t), /TooEarly/); x.now = 9001; await assert.rejects(e.settle(w.a, t, 260n, 0n, await x.result(t, 260n, 0n)), /TooLate/); await e.refund(w.thief, t); await e.withdraw(w.a); await e.withdraw(w.b); assert.deepEqual([await x.bal(w.a), await x.bal(w.b), await x.bal(x.escrow)], [1000n, 1000n, 0n]);
  x = await setup(); ({ w, e } = x); t = x.ticket(); const s = await x.sign(t); await assert.rejects(e.refund(w.a, t), /NotAllowed/); await e.sit(w.a, t, s); await assert.rejects(e.settle(w.a, t, 260n, 0n, await x.result(t, 260n, 0n)), /NotAllowed/); x.now = 2001; await assert.rejects(e.sit(w.b, t, s), /TooLate/); await e.refund(w.a, t); assert.equal(await e.owed(w.a, w.a.address), 130n); assert.equal(await e.owed(w.a, w.b.address), 0n);
});
on('seats: only the named players, once each, on a ticket the referee signed', async () => {
  const x = await setup(), { w, e } = x, t = x.ticket(), s = await x.sign(t); await assert.rejects(e.sit(w.thief, t, s), /NotAllowed/); await e.sit(w.a, t, s); await assert.rejects(e.sit(w.a, t, s), /NotAllowed/); await assert.rejects(e.sit(w.b, { ...t, buyIn: 1n }, s), /BadSignature/); await assert.rejects(e.sit(w.b, t, await x.sign(t, w.thief)), /BadSignature/);
  const self = x.ticket({ b: w.a.address }); await assert.rejects(e.sit(w.a, self, await x.sign(self)), /BadTicket/); await x.c.setCut(w.owner, 1n); await assert.rejects(e.sit(w.b, t, s), /TransferFailed/);
});
on('pausing stops new matches, never a payout; only the owner can change anything', async () => {
  const x = await setup(), { w, e } = x, t = await x.seat(x.ticket()); await assert.rejects(e.change(w.thief, w.thief.address, w.thief.address, false), /NotAllowed/); await e.change(w.owner, w.referee.address, w.house.address, true);
  const t2 = x.ticket({ id: '0x' + '22'.repeat(32) }); await assert.rejects(e.sit(w.a, t2, await x.sign(t2)), /NotAllowed/); await e.settle(w.a, t, 255n, 0n, await x.result(t, 255n, 0n)); await e.withdraw(w.a); assert.equal(await x.bal(w.a), 1125n);
  await e.handOver(w.owner, w.b.address); await assert.rejects(e.takeOver(w.thief), /NotAllowed/); await e.takeOver(w.b); assert.equal(await e.owner(w.a), w.b.address); await assert.rejects(e.change(w.owner, w.a.address, w.a.address, false), /NotAllowed/);
});
