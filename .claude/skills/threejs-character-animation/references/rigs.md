# From performance to one playable rig

This page is about characters that play clips. To move one of these rigs without clips, connect it with [`adopt()`](code-driven.md#a-character-made-for-clips).

## Quaternius and public builds

Use [Quaternius](https://quaternius.com/) Universal Base Characters, compatible Modular Character Outfits and matching UAL 1/2 variants. The Lost Storm used a 65-joint character family and Unreal-Godot GLB library exports. Verify the specific variant and license. An Unreal export label alone does not establish compatibility.

- Inventory the shipped skin joints and animation tracks. Compare names **and** parent paths, bind pose, T/A pose, units, handedness, hip height, shoulders, thumbs and finger axes. Resolve namespaces deliberately. Fail on duplicate targets and missing required joints. Map every used joint explicitly, including identity mappings.
- For corresponding chains in a common coordinate system, let S and T be source and target **world rest rotations**, p the parent and b the bone. Fit a keyed local rotation q as `inverse(Tp) * Sp * q * inverse(Sb) * Tb`. Use identity above the root. Normalize, maintain quaternion continuity and scale hip deltas by the ratio of rest hip heights. Confirm a source rest key reproduces the target rest pose. This formula assumes full local keys. Blender pose deltas already exclude rest transforms.
- Resample the fitted result, split named clips and check loop ends, feet and fingers. Store a hand-local weapon socket from an authored closed fist. Inspect grip through windup, impact and recovery with the final sleeves and gloves.
- Avoid layering automatic retargeting, hand grafts and per-frame grip fixes onto a mismatched skeleton. Extra twist or helper bones can change parent spaces. Bone count alone cannot predict success. If the chains differ, prefer another matching export or use a deliberate offline constraint rig with visual acceptance tests.

[The Lost Storm’s character migration](https://github.com/marginsystems/the-lost-storm/commit/a3f974c0b18fe8385c8c2d995a1f4cc0a3713c65) explains why the MakeHuman workaround was retired. See its [joint manifest](https://github.com/marginsystems/the-lost-storm/blob/44ccbdc8c5e66158aaaadaabe0af34ec99ba02e6/tools/universal-clips.json), [clip fitting](https://github.com/marginsystems/the-lost-storm/blob/44ccbdc8c5e66158aaaadaabe0af34ec99ba02e6/src/render/clip-fit.ts) and [clip overrides](https://github.com/marginsystems/the-lost-storm/blob/44ccbdc8c5e66158aaaadaabe0af34ec99ba02e6/src/render/private-clips.ts).

