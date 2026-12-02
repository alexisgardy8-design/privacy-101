import { ethers } from "hardhat";
import * as fs from "fs";

const TXID = "d2c60f2bf566c1c29f8f349d00cd269ba93244dec7bfd280ea3679cb88ea3a49";

async function main() {
  const ev = await ethers.getContractAt("EvaluatorOffchain", process.env.EVALUATOR_OFFCHAIN_ADDRESS!);
  const proof = fs.readFileSync("notes/monero_tx_proof", "utf8").trim();
  console.log((await (await ev.ex_moneroProof(TXID, proof)).wait())!.hash);
}
main();
