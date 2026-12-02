import { secp256k1 } from "@noble/curves/secp256k1";
import { ethers } from "ethers";

const G = secp256k1.ProjectivePoint.BASE;
const Point = secp256k1.ProjectivePoint;
type P = InstanceType<typeof Point>;

const big = (b: Uint8Array | string) => BigInt(ethers.hexlify(b));

function addressOf(p: P) {
  return ethers.computeAddress(ethers.hexlify(p.toRawBytes(false)));
}

// s = keccak256(S.x || S.y), view tag = first byte
function sharedSecret(S: P) {
  const h = ethers.getBytes(ethers.keccak256(S.toRawBytes(false).slice(1)));
  return { viewTag: h[0], s: big(h) % secp256k1.CURVE.n };
}

export function newKeys() {
  const spend = secp256k1.utils.randomPrivateKey();
  const view = secp256k1.utils.randomPrivateKey();
  return {
    spendingKey: ethers.hexlify(spend),
    viewingKey: ethers.hexlify(view),
    meta: ethers.concat([secp256k1.getPublicKey(spend, true), secp256k1.getPublicKey(view, true)]),
  };
}

// sender side
export function generate(meta: string) {
  const m = ethers.getBytes(meta);
  const Kspend = Point.fromHex(m.slice(0, 33));
  const Kview = Point.fromHex(m.slice(33));
  const r = secp256k1.utils.randomPrivateKey();
  const { viewTag, s } = sharedSecret(Kview.multiply(big(r)));
  return {
    stealthAddress: addressOf(Kspend.add(G.multiply(s))),
    ephemeralPubKey: ethers.hexlify(secp256k1.getPublicKey(r, true)),
    viewTag,
  };
}

// receiver side: returns the stealth private key, or null if not mine
export function check(spendingKey: string, viewingKey: string, R: string, viewTag: number, stealth: string) {
  const { viewTag: tag, s } = sharedSecret(Point.fromHex(ethers.getBytes(R)).multiply(BigInt(viewingKey)));
  if (tag !== viewTag) return null;
  if (addressOf(G.multiply(BigInt(spendingKey)).add(G.multiply(s))) !== ethers.getAddress(stealth)) return null;
  return ethers.toBeHex((BigInt(spendingKey) + s) % secp256k1.CURVE.n, 32);
}
