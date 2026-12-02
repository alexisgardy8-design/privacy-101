// register my meta-address, validate ex1, then ask the bot for a payment (ex2)
import { ethers } from "hardhat";
import * as fs from "fs";
import { newKeys, generate, check } from "./stealth";

const KEYS = "notes/stealth-keys.json";

async function main() {
  const [me] = await ethers.getSigners();
  if (!fs.existsSync(KEYS)) fs.writeFileSync(KEYS, JSON.stringify(newKeys(), null, 2));
  const k = JSON.parse(fs.readFileSync(KEYS, "utf8"));

  // quick self test: send to myself and find it back
  const t = generate(k.meta);
  const key = check(k.spendingKey, k.viewingKey, t.ephemeralPubKey, t.viewTag, t.stealthAddress);
  if (!key || new ethers.Wallet(key).address !== t.stealthAddress) throw new Error("derivation broken");

  const registry = new ethers.Contract(process.env.ERC6538_REGISTRY_ADDRESS!, ["function registerKeys(uint256,bytes)"], me);
  await (await registry.registerKeys(1, k.meta)).wait();

  const ev = await ethers.getContractAt("EvaluatorStealth", process.env.EVALUATOR_STEALTH_ADDRESS!);
  await (await ev.ex1_registered()).wait();
  const rc = await (await ev.ex2_requestPayment()).wait();
  console.log("payment requested at block", rc!.blockNumber);
}
main();
