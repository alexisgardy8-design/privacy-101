use poseidon::poseidon::bn254::{hash_1, hash_2};

global LEVELS: u32 = 20;

/// Root of the Merkle tree containing `leaf` at position `index`.
/// siblings[i] is the sibling of the node at level i (level 0 = leaves).
fn compute_root(leaf: Field, siblings: [Field; LEVELS], index: Field) -> Field {
    let index_bits: [bool; LEVELS] = index.to_le_bits();
    let mut node = leaf;
    for i in 0..LEVELS {
        node = if index_bits[i] { hash_2([siblings[i], node]) } else { hash_2([node, siblings[i]]) };
    }
    node
}

// Public inputs order: root, nullifier_hash, recipient, relayer, fee.
fn main(
    nullifier: Field,
    secret: Field,
    path_siblings: [Field; LEVELS],
    path_index: Field,
    root: pub Field,
    nullifier_hash: pub Field,
    recipient: pub Field,
    relayer: pub Field,
    fee: pub Field,
) {
    let commitment = hash_2([nullifier, secret]);
    assert(hash_1([nullifier]) == nullifier_hash);
    assert(compute_root(commitment, path_siblings, path_index) == root);

    // Bound to the proof as public inputs.
    let _ = recipient * relayer * fee;
}

fn single_leaf_tree(nullifier: Field, secret: Field) -> ([Field; LEVELS], Field) {
    let mut siblings = [0; LEVELS];
    let mut zero = 0;
    let mut root = hash_2([nullifier, secret]);
    for i in 0..LEVELS {
        siblings[i] = zero;
        root = hash_2([root, zero]);
        zero = hash_2([zero, zero]);
    }
    (siblings, root)
}

#[test]
fn test_single_leaf() {
    let (siblings, root) = single_leaf_tree(1, 2);
    main(1, 2, siblings, 0, root, hash_1([1]), 3, 4, 5);
}

#[test]
fn test_second_leaf() {
    let left = hash_2([7, 8]);
    let mut siblings = [0; LEVELS];
    let mut zero = 0;
    let mut root = hash_2([left, hash_2([1, 2])]);
    siblings[0] = left;
    for i in 1..LEVELS {
        zero = hash_2([zero, zero]);
        siblings[i] = zero;
        root = hash_2([root, zero]);
    }
    main(1, 2, siblings, 1, root, hash_1([1]), 3, 4, 5);
}

#[test(should_fail)]
fn test_wrong_secret() {
    let (siblings, root) = single_leaf_tree(1, 2);
    main(1, 3, siblings, 0, root, hash_1([1]), 3, 4, 5);
}

#[test(should_fail)]
fn test_wrong_sibling() {
    let (mut siblings, root) = single_leaf_tree(1, 2);
    siblings[5] = 42;
    main(1, 2, siblings, 0, root, hash_1([1]), 3, 4, 5);
}

#[test(should_fail)]
fn test_wrong_nullifier_hash() {
    let (siblings, root) = single_leaf_tree(1, 2);
    main(1, 2, siblings, 0, root, hash_1([2]), 3, 4, 5);
}
