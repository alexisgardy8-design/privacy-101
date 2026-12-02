import { ethers } from "hardhat";

async function main() {
  const [me] = await ethers.getSigners();
  const t = await ethers.getContractAt("TDERC20_PRIVACY", process.env.TDERC20_ADDRESS!);
  const st = await ethers.getContractAt("EvaluatorStealth", process.env.EVALUATOR_STEALTH_ADDRESS!);
  const off = await ethers.getContractAt("EvaluatorOffchain", process.env.EVALUATOR_OFFCHAIN_ADDRESS!);
  console.log("points:", ethers.formatEther(await t.balanceOf(me.address)));
  console.log("monero:", await off.exerciseProgression(me.address, 1));
  for (let i = 1; i <= 3; i++) console.log(`stealth ex${i}:`, await st.exerciseProgression(me.address, i));
}
main();
