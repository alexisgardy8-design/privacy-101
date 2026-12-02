// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import "../pool/IMiniPool.sol";
import "../pool/IVerifier.sol";
import "../pool/IncrementalMerkleTree.sol";

interface IAssociationProvider {
    function isKnownAssociationRoot(bytes32 root) external view returns (bool);
}

contract MiniPool is IMiniPoolAssociation, IncrementalMerkleTree {
    uint256 public constant DENOMINATION = 0.001 ether;

    IVerifier public immutable verifier;
    IVerifier public immutable associationVerifier;
    IAssociationProvider public immutable associationProvider;

    mapping(bytes32 => bool) public isSpent;

    constructor(IVerifier verifier_, IVerifier associationVerifier_, IAssociationProvider provider_)
        IncrementalMerkleTree(20)
    {
        verifier = verifier_;
        associationVerifier = associationVerifier_;
        associationProvider = provider_;
    }

    function deposit(bytes32 commitment) external payable {
        require(msg.value == DENOMINATION, "wrong amount");
        uint32 index = _insert(commitment);
        emit Deposit(commitment, index, block.timestamp);
    }

    function withdraw(
        bytes calldata proof,
        bytes32 root,
        bytes32 nullifierHash,
        address payable recipient,
        address payable relayer,
        uint256 fee
    ) external {
        bytes32[] memory inputs = new bytes32[](5);
        inputs[0] = root;
        inputs[1] = nullifierHash;
        inputs[2] = _toField(recipient);
        inputs[3] = _toField(relayer);
        inputs[4] = bytes32(fee);
        _checkAndPay(verifier, proof, inputs, root, nullifierHash, recipient, relayer, fee);
    }

    function withdrawWithAssociation(
        bytes calldata proof,
        bytes32 root,
        bytes32 associationRoot,
        bytes32 nullifierHash,
        address payable recipient,
        address payable relayer,
        uint256 fee
    ) external {
        require(associationProvider.isKnownAssociationRoot(associationRoot), "unknown association root");
        bytes32[] memory inputs = new bytes32[](6);
        inputs[0] = root;
        inputs[1] = associationRoot;
        inputs[2] = nullifierHash;
        inputs[3] = _toField(recipient);
        inputs[4] = _toField(relayer);
        inputs[5] = bytes32(fee);
        _checkAndPay(associationVerifier, proof, inputs, root, nullifierHash, recipient, relayer, fee);
    }

    function _checkAndPay(
        IVerifier v,
        bytes calldata proof,
        bytes32[] memory inputs,
        bytes32 root,
        bytes32 nullifierHash,
        address payable recipient,
        address payable relayer,
        uint256 fee
    ) internal {
        require(fee <= DENOMINATION, "fee too high");
        require(!isSpent[nullifierHash], "note already spent");
        require(isKnownRoot(root), "unknown root");
        require(v.verify(proof, inputs), "invalid proof");

        isSpent[nullifierHash] = true;
        emit Withdrawal(recipient, nullifierHash, relayer, fee);

        (bool ok, ) = recipient.call{value: DENOMINATION - fee}("");
        require(ok, "payment failed");
        if (fee > 0) {
            (ok, ) = relayer.call{value: fee}("");
            require(ok, "fee payment failed");
        }
    }

    function _toField(address a) internal pure returns (bytes32) {
        return bytes32(uint256(uint160(a)));
    }
}
