// no nargo installed, so the circuit tests are run with noir_js
import { compileCircuit } from "../scripts/lib/noir";
import { createNote, merklePath, withdrawalInputs } from "../scripts/lib/pool";

const ZERO = "0x" + "00".repeat(20);
const load = new Function("m", "return import(m)") as (m: string) => Promise<any>;

async function main() {
  const { Noir } = await load("@noir-lang/noir_js");
  const noir = new Noir(await compileCircuit("circuits/minipool"));

  const n = createNote(), other = createNote();
  const path = merklePath([other.commitment, n.commitment, createNote().commitment], 1);
  const good = withdrawalInputs(n, path, "0x" + "11".repeat(20), ZERO, 0n);

  const cases: Record<string, any> = {
    valid: good,
    "wrong secret": { ...good, secret: String(n.secret + 1n) },
    "wrong sibling": { ...good, path_siblings: path.siblings.map((x, i) => String(i === 3 ? 42n : x)) },
    "wrong nullifier hash": { ...good, nullifier_hash: String(other.nullifierHash) },
    "wrong index": { ...good, path_index: "0" },
  };
  for (const [name, inputs] of Object.entries(cases)) {
    const ok = await noir.execute(inputs).then(() => true, () => false);
    console.log(name, ok ? "accepted" : "rejected");
  }
}
main().then(() => process.exit(0));
