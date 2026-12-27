---
license: apache-2.0
base_model: Peacockery/hubert-base-phoneme-en
tags:
- onnx
- phoneme-recognition
- pronunciation-assessment
- english
- quantized
---

# hubert-base-phoneme-en-onnx

ONNX conversion of
[Peacockery/hubert-base-phoneme-en](https://huggingface.co/Peacockery/hubert-base-phoneme-en)
— a HuBERT-base (95M) fine-tune on LibriSpeech-960 for ARPAbet phoneme CTC
(base: [facebook/hubert-base-ls960](https://huggingface.co/facebook/hubert-base-ls960)).

## hubert_phoneme_int8.onnx (116 MB)

The phoneme-CTC acoustic, updated October 2026 to a speaker-disjoint
fine-tune of the source model on human L2 English. The previous export
remains available in this repository's history.

- **Training:** speechocean762 (Apache-2.0), 16 kHz; speaker-disjoint
  180 train / 20 dev / 50 test speakers; 1,200 train + 200 dev + 500 test
  utterances (seed 0), 2 epochs; CTC over the model's 41-token ARPAbet
  vocabulary; AdamW, lr 1e-5, batch 4 (gradient accumulation 2), MPS.
- **Held-out** (before = the fine-tuning starting point, same held-out
  speakers): test PER 35.32% → 20.71%, CTC loss 1.5584 → 0.7991; dev PER
  20.46% (200-utterance dev split).
- **Export:** PyTorch → ONNX (opset 17, IR 8) → onnxruntime dynamic int8
  (MatMul/Gemm weights only). The conv feature extractor stays fp32 so the
  graph loads on reduced mobile ONNX runtimes without a `ConvInteger` kernel.
  The int8 export was validated against fp32 on held-out utterances.
- **Output:** per-frame phoneme posteriors; 20 ms frames; 39 stress-less
  ARPAbet tokens + `[UNK]`/`[PAD]`/`<s>`/`</s>`; CTC blank = `[PAD]` (id 40).
  Input: zero-mean/unit-variance 16 kHz mono float samples.
- **sha256:** `87d0debefeef6ebbc2b5e5bcdafeeebf171714c424abe517c66cedac198eba06`
- **License:** Apache-2.0, inherited from the source model, its base, and
  the fine-tuning dataset. Original authors: Peacockery (fine-tune), Meta
  (HuBERT base); dataset: speechocean762.

## hubert_phoneme_emb.onnx (116 MB)

The original-weight int8 export of the source model with the pre-head hidden
state exposed — one added `Identity` node and two extra graph outputs:
`hidden_states` (the layer-11 final-layer-norm tensor the CTC head consumes,
768 float values per 20 ms frame) and `hidden_mid` (the layer-6 equivalent).
Its `logits` match the previous export of `hubert_phoneme_int8.onnx` on real
takes; it is unchanged by the October 2026 fine-tune of the acoustic file.

- **Changes:** graph outputs only relative to the original export — no
  retraining, no weight or quantization change (+328 bytes of metadata).
- **sha256:** `de142bc9db527a97ec61d2e8b42722acb78d20c28ee046d2a3e0d95cfbb49f74`
