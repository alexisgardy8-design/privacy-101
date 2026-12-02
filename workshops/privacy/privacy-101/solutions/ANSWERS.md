# Privacy 101 — Answers

Student address: `0x26Fa08480c08F58Fe3bf2131B47B1e0E18be641b`

## Part 1 — Deanonymize Me (set 1)

| Ex | Answer | How |
|---|---|---|
| 1 | `0xfc829b91a679edcf1d96fbb2921985453d6f64d4` | First incoming tx of the burner `0x926e…a6c6` |
| 2 | `0x3e13a6b8328380e276e0e9a7c471dd3183367cd8` | Payout of 0.001126364 ETH, same amount deposited |
| 3 | `0x45e84ec03c2ec819128bcf43dd566ead4a3f1084` | Deposits e486/c003 already paid out at blocks 12118512/13; only 45e8 pending before 12118516 |
| 4 | `0x4eb3835b9a14ebbb479cacf986b4fb9f7a5c0f1a` | It funded the recipient's gas (0.00015 ETH) and deposited in the crowd mixer |
| 5 | `0xd52d1a330ea7de94c379fad6bbff56dd38bd811d` | 3 of the 5 recipients forward to it |

1. Fixed denomination plus a non-custodial withdrawal proof (no amount fingerprint, no operator).
2. 9 other pending deposits: the anonymity set (size 10).
3. Through a relayer paid from the withdrawn funds (fee bound in the proof), or a gas-less flow.
4. Non-custodial (funds released only by a proof) and unlinkable (ZK proof of membership + nullifier), so the operator neither holds funds nor knows the links.
5. Funding link, amount fingerprint, timing, common-input-ownership / clustering, change detection, behavioural fingerprints.

## Part 2 — Monero (stagenet)

Exercise 2 (observer view of a transaction): amounts are Pedersen commitments (only the fee is clear); recipients are one-time output keys, no address; each input lists 16 ring members and nobody can tell the real one; the key image prevents double spends without revealing the spent output; an observer still sees fee, size, number of inputs/outputs, timing, and the remote node sees the IP.

Exercise 3: a view-only wallet sees incoming transfers only; outgoing spends need key images, which require the spend key.

Mining questions: expected time = difficulty / hashrate (≈ 9.4M / 2000 H/s ≈ 78 min on stagenet; years on mainnet, hence pools); the coinbase output goes to a one-time key (no address) but its amount is public, because new coins must be auditable against the emission curve; a solo miner reveals its IP to peers; RandomX on CPUs keeps mining decentralised.

## Part 3 — Zcash

Exercise 2 cannot be graded: the README lists no Zcash grading address.
1. Opt-in privacy shrinks the shielded anonymity set to the shielded users.
2. Ring: small fixed decoy set, no trusted setup, statistical attacks possible; shielded pool: whole pool as anonymity set, heavier proofs.
3. The nullifier is a PRF of a secret key and the note, unlinkable to the commitment without that secret.
4. Monero: view key / tx proofs; Zcash: viewing keys (UFVK) or payment disclosure.

## Part 5 — Stealth addresses

1. Use a relayer / paymaster (ERC-4337) or an EIP-7702 sponsored tx, or have the sender also fund gas.
2. Everyone: the claim tx links the student address to the stealth address. A ZK proof of knowledge of the key (Semaphore-like) avoids it.
3. Who announced/paid (the student) and when, and the amount; not who the recipient is.
4. 8 bits of the shared-secret hash leak, reducing security of the hash by 8 bits and allowing cheap filtering.
5. Reproduces the stealth (recipient) layer only; sender and amount are public.
6. The bot's payment tx and the announcement come right after `ex2_requestPayment` (timing) from the bot address; the bot should batch and delay payments.
7. From the sender's own input keys (sum of input private keys), combined with the outpoints.

## Part 6 — Semaphore voting

Voting contract: `0x45A21262111ad72C05524610BFa8bFF8d47dF7a1`
1. The proof is anonymous but the transaction sender is not; anonymity requires a relayer.
2. Joining reveals membership, not which vote is yours.
3. Anonymity set of 2.
4. The message (vote) is a public input bound to the proof.
5. A proof made for another ballot could be replayed; the scope is the replay domain.
6. Group = all deposit commitments, scope = the pool (one nullifier per note).
7. MACI: encrypted votes to a coordinator, key changes make vote-selling unverifiable.

## Part 8 — MiniPool

Pool: `0xE5D6265f33C2E8abdEABd04E6D54d4A8E27395c5` (association bonus included)
1. Only my deposits: anonymity set = 1 (known depositor).
2. A deposit followed shortly by a withdrawal in a near-empty pool links them.
3. Variable amounts would leak an amount fingerprint (part 1, ex 2).
4. Without relayer: funded by someone (linkable); with relayer: fee paid out of the withdrawal.
5. It reveals deposit order/time, which helps timing analysis but not the link itself.
6. Same commitment → same nullifier: only one withdrawal, the second deposit is lost.
7. Collisions allow fake notes; a verifier bug allows draining; a compromised setup allows forged proofs (UltraHonk needs only a universal setup).
8. Association set of size 1 deanonymises the withdrawal.
