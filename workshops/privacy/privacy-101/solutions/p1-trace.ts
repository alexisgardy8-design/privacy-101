// ADDRS=0x..,0x.. npx hardhat run --network sepolia solutions/p1-trace.ts
// prints every ETH transfer (normal + internal) in and out of each address
import { ethers } from "hardhat";

async function transfers(addr: string, dir: "toAddress" | "fromAddress") {
  const res = await (ethers.provider as any).send("alchemy_getAssetTransfers", [{
    fromBlock: ethers.toQuantity(Number(process.env.FROM_BLOCK)),
    [dir]: addr,
    category: ["external", "internal"],
    order: "asc",
  }]);
  return res.transfers;
}

async function main() {
  const [me] = await ethers.getSigners();
  const ev = await ethers.getContractAt("EvaluatorTracing", process.env.EVALUATOR_TRACING_ADDRESS!);
  console.log("set", await ev.setOf(me.address));
  for (let i = 1; i <= 5; i++) console.log("challenge", i, await ev.getChallenge(i, me.address));

  for (const a of (process.env.ADDRS || "").split(",").filter(Boolean)) {
    console.log("##", a);
    for (const dir of ["toAddress", "fromAddress"] as const)
      for (const t of await transfers(a, dir))
        console.log(parseInt(t.blockNum), t.hash, t.from, "->", t.to, t.value, t.category);
  }
}
main();
