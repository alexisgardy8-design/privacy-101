// Part 8: run with --network sepolia, or without network to test locally.
import { ethers, network } from "hardhat";
import * as fs from "fs";
import { POSEIDON_T3, deployHonkVerifier, deployPoseidonT3 } from "../scripts/lib/deploy";
import { compileCircuit, Prover } from "../scripts/lib/noir";
import { createNote, merklePath, toBytes32, withdrawalInputs, Note } from "../scripts/lib/pool";

const local = network.name === "hardhat";
const STATE = local ? "notes/pool-local.json" : "notes/pool-state.json";
const DENOM = ethers.parseEther("0.001");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let st: any = !local && fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};
const save = () => fs.writeFileSync(STATE, JSON.stringify(st, null, 2));

function note(name: string): Note {
  st.notes ??= {};
  if (!st.notes[name]) {
    const n = createNote();
    st.notes[name] = { nullifier: n.nullifier.toString(), secret: n.secret.toString() };
    save();
  }
  return createNote(BigInt(st.notes[name].nullifier), BigInt(st.notes[name].secret));
}

// my RPC only accepts one pending tx at a time, so retry
async function send(label: string, f: () => Promise<any>) {
  for (let i = 0; i < 20; i++) {
    try {
      const r = await (await f()).wait();
      console.log(label, r.hash, "gas", r.gasUsed);
      return;
    } catch (e: any) {
      if (!String(e.message).includes("in-flight")) throw e;
      await sleep(6000);
    }
  }
}

// alchemy free tier: getLogs limited to 10 blocks
async function poolLeaves(): Promise<bigint[]> {
  const pool = await ethers.getContractAt("MiniPool", st.pool);
  const last = await ethers.provider.getBlockNumber();
  const leaves: bigint[] = [];
  for (let b = st.poolBlock; b <= last; b += 10)
    for (const e of (await pool.queryFilter(pool.filters.Deposit(), b, Math.min(b + 9, last))) as any[])
      leaves[Number(e.args.leafIndex)] = BigInt(e.args.commitment);
  return leaves;
}

const provers: Record<string, Prover> = {};
async function prove(circuit: string, inputs: any) {
  provers[circuit] ??= await Prover.create(await compileCircuit(circuit));
  return (await provers[circuit].prove(inputs)).proof;
}

async function withdrawProof(n: Note, recipient: string, relayer = ethers.ZeroAddress, fee = 0n) {
  const leaves = await poolLeaves();
  const path = merklePath(leaves, leaves.indexOf(n.commitment));
  const proof = await prove("circuits/minipool", withdrawalInputs(n, path, recipient, relayer, fee));
  return { proof, root: toBytes32(path.root), nullifierHash: toBytes32(n.nullifierHash) };
}

async function main() {
  const [me] = await ethers.getSigners();
  let evAddr = process.env.EVALUATOR_POOL_ADDRESS!;
  let poseidon = process.env.POSEIDON_T3_ADDRESS!;
  if (local) {
    const td = await (await ethers.getContractFactory("TDERC20_PRIVACY")).deploy("T", "T", 0);
    poseidon = (await deployPoseidonT3()).target as string;
    const e = await (await ethers.getContractFactory("EvaluatorPool", { libraries: { [POSEIDON_T3]: poseidon } })).deploy(td.target);
    await td.setTeacher(e.target, true);
    evAddr = e.target as string;
  }
  const ev = await ethers.getContractAt("EvaluatorPool", evAddr);
  const done = (i: number) => ev.exerciseProgression(me.address, i);
  const to = await ev.recipientOf(me.address);

  // step 2
  if (!st.pool) {
    const verifier = await deployHonkVerifier("contracts/Verifier.sol");
    const assocVerifier = await deployHonkVerifier("contracts/AssociationVerifier.sol");
    const MiniPool = await ethers.getContractFactory("MiniPool", { libraries: { [POSEIDON_T3]: poseidon } });
    const pool = await MiniPool.deploy(verifier.target, assocVerifier.target, evAddr);
    const rc = await pool.deploymentTransaction()!.wait();
    st.pool = pool.target;
    st.poolBlock = rc!.blockNumber;
    save();
    console.log("MiniPool", st.pool);
  }
  if (!(await done(2))) await send("submitPool", () => ev.submitPool(st.pool));

  // steps 3-4
  const n1 = note("step3");
  if (!(await done(3))) await send("ex3_deposit", () => ev.ex3_deposit(toBytes32(n1.commitment), { value: DENOM }));
  if (!(await done(4))) {
    const p = await withdrawProof(n1, to);
    await send("ex4_withdraw", () => ev.ex4_withdraw(p.proof, p.root, p.nullifierHash));
  }

  // steps 5-6: proof made before the next deposit, so its root becomes stale
  const n5 = note("step5"), n6 = note("step6");
  if (!(await done(6))) {
    if (!st.dep5) { await send("deposit 5", () => ev.ex3_deposit(toBytes32(n5.commitment), { value: DENOM })); st.dep5 = true; save(); }
    st.p5 ??= await withdrawProof(n5, to);
    save();
    if (!(await done(5))) await send("ex5_unknownRoot", () => ev.ex5_unknownRoot(st.p5.proof, st.p5.nullifierHash));
    if (!st.dep6) { await send("deposit 6", () => ev.ex3_deposit(toBytes32(n6.commitment), { value: DENOM })); st.dep6 = true; save(); }
    await send("ex6_staleRoot", () => ev.ex6_staleRoot(st.p5.proof, st.p5.root, st.p5.nullifierHash));
  }

  // step 7
  if (!(await done(7))) {
    const p = await withdrawProof(n6, to, evAddr, ethers.parseEther("0.0001"));
    await send("ex7_relay", () => ev.ex7_relay(p.proof, p.root, p.nullifierHash));
  }

  // bonus
  if (!(await done(8))) {
    const nb = note("bonus");
    const c = toBytes32(nb.commitment);
    if (!st.depB) { await send("deposit bonus", () => ev.ex3_deposit(c, { value: DENOM })); st.depB = true; save(); }
    if (!(await ev.isApproved(c))) await send("requestApproval", () => ev.requestApproval(c));

    // rebuild the association tree, with an RPC that serves big log ranges
    const rpc = local ? ethers.provider : new ethers.JsonRpcProvider(process.env.LOGS_RPC || "https://sepolia.gateway.tenderly.co");
    const evr = ev.connect(rpc as any) as typeof ev;
    const last = await rpc.getBlockNumber();
    const approved: bigint[] = [];
    for (let b = local ? 0 : Number(process.env.FROM_BLOCK); b <= last; b += 50000)
      for (const e of (await evr.queryFilter(ev.filters.CommitmentApproved(), b, Math.min(b + 49999, last))) as any[])
        approved[Number(e.args.leafIndex)] = BigInt(e.args.commitment);

    const leaves = await poolLeaves();
    const p = merklePath(leaves, leaves.indexOf(nb.commitment));
    const a = merklePath(approved, approved.indexOf(nb.commitment));
    const proof = await prove("circuits/minipool_association", {
      ...withdrawalInputs(nb, p, to, ethers.ZeroAddress, 0n),
      association_siblings: a.siblings.map(String),
      association_index: String(a.index),
      association_root: String(a.root),
    });
    await send("bonus_association", () =>
      ev.bonus_association(proof, toBytes32(p.root), toBytes32(a.root), toBytes32(nb.nullifierHash)));
  }

  for (let i = 2; i <= 8; i++) console.log("step", i, await done(i));
  for (const p of Object.values(provers)) await p.destroy();
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
