# DEFINARI

A plain-language, vendor-neutral glossary of the language of frontier
technology — **starting with AI and agentic engineering**, growing outward to
the bleeding edge of computing and science. For builders, the AI-curious, and
the agents reading along.

Definitions aim to be short, correct, and jargon-light. A living resource —
terms are added as the field moves.

---

## 1 · AI foundations

- **artificial intelligence (AI)** — systems that perform tasks normally associated with human intelligence: perception, reasoning, language, decision-making.
- **machine learning (ML)** — building systems that improve at a task by learning patterns from data instead of following hand-written rules.
- **deep learning** — ML using many-layered neural networks; the approach behind modern vision, speech, and language systems.
- **neural network** — a model of interconnected "neurons" (weighted sums plus nonlinearities) that learns to map inputs to outputs.
- **parameters / weights** — the numbers a model learns during training; modern models have billions. The weights *are* what the model knows.
- **training vs inference** — training adjusts weights from data; inference runs the trained model to produce outputs. Training is far costlier.
- **gradient descent / backpropagation** — the learning loop: measure error, propagate it backward through the network, nudge weights to reduce it.
- **tensor** — a multi-dimensional array of numbers; the core data structure neural networks compute over.
- **GPU / TPU / accelerator** — specialized chips for the massively parallel matrix math that training and inference demand.
- **supervised / unsupervised / self-supervised** — learning from labeled data / from unlabeled structure / from labels the data generates about itself (how LLMs pretrain).

## 2 · Large language models

- **large language model (LLM)** — a neural network trained on vast text to predict the next token; the engine behind modern chat assistants.
- **token** — the unit an LLM reads and writes: a word-piece, roughly ¾ of an English word. Usage, limits, and cost are counted in tokens.
- **tokenizer** — the component that splits text into tokens and back; models tokenize differently.
- **context window** — the maximum tokens a model can consider at once (prompt plus output). Larger windows hold more, but attention can still thin out.
- **transformer** — the neural architecture (2017, "Attention Is All You Need") underlying nearly all modern LLMs.
- **attention** — the mechanism that lets a model weigh which other tokens matter for the current one; the transformer's central operation.
- **autoregressive** — generating one token at a time, each conditioned on all the tokens before it.
- **foundation model** — a large model pretrained on broad data, then adapted to many downstream tasks.
- **pretraining** — the initial, expensive self-supervised pass over a huge corpus that gives a model its general capability.
- **temperature** — a sampling control: low values make output focused and repeatable, high values make it diverse and creative.
- **top-p / top-k sampling** — strategies for picking the next token from the probability distribution (nucleus cutoff / fixed-count cutoff).
- **perplexity** — a measure of how well a model predicts text; lower is better.
- **quantization** — shrinking a model by storing weights at lower numeric precision, trading a little accuracy for speed and memory.
- **distillation** — training a smaller "student" model to imitate a larger "teacher," keeping much of its ability at lower cost.
- **mixture of experts (MoE)** — an architecture that routes each token to a few specialized sub-networks, growing capacity without growing per-token compute.

## 3 · Prompting & generation

- **prompt** — the input text and context given to a model to elicit a response.
- **prompt engineering** — crafting prompts and surrounding context to get useful, correct outputs reliably.
- **system prompt** — a stable instruction set that frames a model's role and rules for a conversation.
- **zero-shot / few-shot** — asking with no examples / with a handful of in-prompt examples to steer behavior.
- **in-context learning** — a model adapting to a task purely from examples in the prompt, with no change to its weights.
- **chain-of-thought (CoT)** — prompting or training a model to reason step by step before answering, which lifts performance on hard problems.
- **retrieval-augmented generation (RAG)** — fetching relevant documents at query time and feeding them to the model so answers are grounded in real sources.
- **grounding** — tying a model's output to verifiable sources or data to reduce fabrication.
- **hallucination** — a fluent but false or unsupported output; a central reliability problem in generative AI.
- **structured output** — constraining a model to emit valid JSON or a schema so results are machine-usable.
- **function / tool calling** — a model emitting a structured request to invoke an external tool, then using the returned result.

## 4 · Agents & agentic systems

- **agent** — an AI system that pursues a goal over multiple steps, choosing actions (often tool calls) and reacting to results.
- **agentic** — describing software where the model drives a loop of decisions and actions, rather than a single prompt-to-answer exchange.
- **tool use** — an agent calling external functions — search, code execution, APIs — to act beyond generating text.
- **ReAct** — an agent pattern that interleaves reasoning ("thought") with actions and observations.
- **orchestration** — the control layer that coordinates steps, tools, and models toward a task.
- **multi-agent system** — several specialized agents collaborating, e.g. a planner, workers, and a critic.
- **Model Context Protocol (MCP)** — an open standard for connecting AI applications to external tools and data through a common interface.
- **agent memory** — mechanisms that let an agent persist and recall information across steps or sessions.
- **human-in-the-loop** — keeping a person in the decision path to approve, correct, or steer an autonomous system.
- **autonomy level** — how much an agent does unattended, from suggestion-only to fully self-directed.

## 5 · Training, tuning & alignment

- **fine-tuning** — further training a pretrained model on task- or domain-specific data to specialize it.
- **LoRA / PEFT** — parameter-efficient fine-tuning: adapt a model by training small added weights instead of all of them.
- **instruction tuning** — fine-tuning on instruction-and-response pairs so a model follows directions well.
- **RLHF** — Reinforcement Learning from Human Feedback: aligning a model to human preferences through a learned reward signal.
- **RLAIF / constitutional AI** — using AI-generated feedback (against a set of written principles) alongside or instead of human labels.
- **DPO (direct preference optimization)** — aligning a model straight from preference pairs, without a separate reward model.
- **reward model** — a model that scores outputs by predicted human preference; the signal RLHF optimizes against.
- **alignment** — the work of making a model's behavior match human intent and values.
- **red-teaming** — adversarially probing a model to surface harmful or failure behaviors before release.
- **synthetic data** — model-generated data used to augment or replace human-collected training sets.

## 6 · Retrieval, evaluation & safety

- **embedding** — a vector of numbers representing the meaning of text or an image, so similar items sit close together.
- **vector database** — a store optimized for similarity search over embeddings; the backbone of RAG.
- **semantic search** — finding results by meaning (via embeddings) rather than exact keyword match.
- **nearest-neighbor search (kNN / ANN)** — retrieving the closest vectors to a query; approximate (ANN) trades exactness for speed at scale.
- **chunking** — splitting documents into passages sized for embedding and retrieval.
- **reranking** — a second-pass model that reorders retrieved candidates by relevance.
- **benchmark / eval** — a standardized test or custom suite measuring capability, quality, or regression.
- **prompt injection** — an attack where malicious input text overrides a model's intended instructions.
- **jailbreak** — a prompt crafted to bypass a model's safety constraints.
- **guardrails** — filters and rules that constrain what a model can accept as input or produce as output.
- **interpretability** — research into understanding what a model has learned and why it behaves as it does.
- **bias** — systematic skew in outputs that reflects skew in training data or design choices.

## 7 · Frontier (growing)

> Starts with AI; this section will broaden into bleeding-edge computing,
> science, and engineering as the glossary grows.

- **multimodal** — models that handle several input and output types — text, image, audio, video — within one system.
- **reasoning model / test-time compute** — models that spend extra computation at inference to "think" through harder problems.
- **world model** — a system that learns an internal simulation of an environment to predict outcomes and plan.
- **on-device / edge AI** — running models locally on phones, laptops, or sensors instead of the cloud, for privacy and latency.
- **frontier model** — the largest, most capable models at the current edge of the field.
- **AI safety** — the field concerned with making advanced AI systems reliable, controllable, and beneficial.

---
*Definari · clear definitions for the frontier of technology · a public, open work in progress.*
