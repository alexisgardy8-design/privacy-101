use poseidon::poseidon::bn254::{hash_1, hash_2};

global LEVELS: u32 = 20;

fn compute_root(leaf: Field, siblings: [Field; LEVELS], index: Field) -> Field {
    let index_bits: [bool; LEVELS] = index.to_le_bits();
    let mut node = leaf;
    for i in 0..LEVELS {
        node = if index_bits[i] { hash_2([siblings[i], node]) } else { hash_2([node, siblings[i]]) };
    }
    node
}

// Public inputs order: root, association_root, nullifier_hash, recipient, relayer, fee.
fn main(
    nullifier: Field,
    secret: Field,
    path_siblings: [Field; LEVELS],
    path_index: Field,
    association_siblings: [Field; LEVELS],
    association_index: Field,
    root: pub Field,
    association_root: pub Field,
    nullifier_hash: pub Field,
    recipient: pub Field,
    relayer: pub Field,
    fee: pub Field,
) {
    let commitment = hash_2([nullifier, secret]);
    assert(hash_1([nullifier]) == nullifier_hash);
    assert(compute_root(commitment, path_siblings, path_index) == root);
    assert(compute_root(commitment, association_siblings, association_index) == association_root);
    let _ = recipient * relayer * fee;
}

fn single_leaf_tree(leaf: Field) -> ([Field; LEVELS], Field) {
    let mut siblings = [0; LEVELS];
    let mut zero = 0;
    let mut root = leaf;
    for i in 0..LEVELS {
        siblings[i] = zero;
        root = hash_2([root, zero]);
        zero = hash_2([zero, zero]);
    }
    (siblings, root)
}

#[test]
fn test_ok() {
    let (s, r) = single_leaf_tree(hash_2([1, 2]));
    main(1, 2, s, 0, s, 0, r, r, hash_1([1]), 3, 4, 5);
}

#[test(should_fail)]
fn test_not_approved() {
    let (s, r) = single_leaf_tree(hash_2([1, 2]));
    let (s2, r2) = single_leaf_tree(hash_2([7, 8]));
    main(1, 2, s, 0, s2, 0, r, r2, hash_1([1]), 3, 4, 5);
}
