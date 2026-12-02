import { ethers } from "hardhat";
import * as fs from "fs";
import { Group, Identity, generateProof } from "@semaphore-protocol/core";

const FILE = "notes/voting.json";
const asTuple = (p: any): any => [p.merkleTreeDepth, p.merkleTreeRoot, p.nullifier, p.message, p.scope, p.points];

async function main() {
  const [me] = await ethers.getSigners();
  const ev = await ethers.getContractAt("EvaluatorVoting", process.env.EVALUATOR_VOTING_ADDRESS!);
  const st = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : {};
  const save = () => fs.writeFileSync(FILE, JSON.stringify(st, null, 2));
  const done = (i: number) => ev.exerciseProgression(me.address, i);

  // ex1
  if (!st.voting) {
    const v = await (await ethers.getContractFactory("Voting")).deploy(process.env.SEMAPHORE_ADDRESS!);
    await v.waitForDeployment();
    st.voting = v.target;
    save();
  }
  const voting = await ethers.getContractAt("Voting", st.voting);
  if (!(await done(1))) await (await ev.submitVoting(st.voting)).wait();

  // ex2: 3 identities, saved before joining
  st.identities ??= [1, 2, 3].map(() => new Identity().export());
  st.joined ??= 0;
  save();
  const ids: Identity[] = st.identities.map((s: string) => Identity.import(s));
  while (st.joined < ids.length) {
    await (await voting.join(ids[st.joined].commitment)).wait();
    st.joined++;
    save();
  }
  if (!(await done(2))) await (await ev.ex2_members()).wait();

  // the group is only my 3 members, in join order
  const group = new Group(ids.map((i) => i.commitment));
  const ballot = await voting.ballotId();

  if (!(await done(3))) await (await ev.ex3_vote(asTuple(await generateProof(ids[0], group, 1, ballot)))).wait();
  // same identity, other option -> same nullifier
  if (!(await done(4))) await (await ev.ex4_doubleVote(asTuple(await generateProof(ids[0], group, 0, ballot)))).wait();
  // another identity, wrong scope
  if (!(await done(5))) await (await ev.ex5_wrongScope(asTuple(await generateProof(ids[1], group, 1, ballot + 1n)))).wait();

  for (let i = 1; i <= 5; i++) console.log("ex" + i, await done(i));
  console.log("tally", await voting.tally(0), await voting.tally(1));
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
