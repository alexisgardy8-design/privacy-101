// pay the instructor through a stealth address, my address in the metadata
import { ethers } from "hardhat";
import * as fs from "fs";
import { generate } from "./stealth";

const INSTRUCTOR = "0x88B3a71021EC789A6CAEBc95be0A277F2462fFC0";
const FILE = "notes/stealth-ex3.json";

async function main() {
  const [me] = await ethers.getSigners();
  if (fs.existsSync(FILE)) return console.log("already done", fs.readFileSync(FILE, "utf8"));

  const registry = new ethers.Contract(process.env.ERC6538_REGISTRY_ADDRESS!, ["function stealthMetaAddressOf(address,uint256) view returns (bytes)"], me);
  const t: any = generate(await registry.stealthMetaAddressOf(INSTRUCTOR, 1));
  fs.writeFileSync(FILE, JSON.stringify(t, null, 2)); // keep it in case a tx fails

  const announcer = new ethers.Contract(process.env.ERC5564_ANNOUNCER_ADDRESS!, ["function announce(uint256,address,bytes,bytes)"], me);
  const metadata = ethers.concat([ethers.toBeHex(t.viewTag, 1), me.address]);
  t.announce = (await (await announcer.announce(1, t.stealthAddress, t.ephemeralPubKey, metadata)).wait()).hash;
  t.payment = (await (await me.sendTransaction({ to: t.stealthAddress, value: ethers.parseEther("0.0001") })).wait())!.hash;
  fs.writeFileSync(FILE, JSON.stringify(t, null, 2));
  console.log(t);
}
main();
