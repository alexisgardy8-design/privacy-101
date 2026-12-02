// scan announcements, find the bot's payment and claim it
import { ethers } from "hardhat";
import * as fs from "fs";
import { check } from "./stealth";

const FROM = 12257659; // block of my ex2_requestPayment

async function main() {
  const [me] = await ethers.getSigners();
  const k = JSON.parse(fs.readFileSync("notes/stealth-keys.json", "utf8"));
  const rpc = new ethers.JsonRpcProvider(process.env.LOGS_RPC || "https://sepolia.gateway.tenderly.co");
  const announcer = new ethers.Contract(process.env.ERC5564_ANNOUNCER_ADDRESS!, [
    "event Announcement(uint256 indexed schemeId, address indexed stealthAddress, address indexed caller, bytes ephemeralPubKey, bytes metadata)",
  ], rpc);
  const ev = await ethers.getContractAt("EvaluatorStealth", process.env.EVALUATOR_STEALTH_ADDRESS!);

  for (const e of (await announcer.queryFilter(announcer.filters.Announcement(1), FROM)) as any[]) {
    const { stealthAddress, ephemeralPubKey, metadata } = e.args;
    let key = null;
    try { key = check(k.spendingKey, k.viewingKey, ephemeralPubKey, ethers.getBytes(metadata)[0], stealthAddress); } catch {} // garbage announcements
    if (!key) continue;
    console.log("found", stealthAddress);
    if ((await ev.stealthAddressHash(me.address)) !== ethers.keccak256(stealthAddress)) continue;
    const sig = await new ethers.Wallet(key).signMessage(await ev.claimMessage(me.address));
    console.log("claimed", (await (await ev.ex2_claim(sig)).wait())!.hash);
    return;
  }
  console.log("nothing yet, the bot has not paid");
}
main();
