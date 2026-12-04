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
- **generative AI (GenAI)** — AI that creates new content — text, images, audio, video, code — rather than only classifying or scoring existing data.
- **reinforcement learning (RL)** — learning by trial and error: a system takes actions, receives rewards or penalties, and shifts its behavior toward whatever earns more reward.
- **loss function** — the score of how wrong a model's outputs are during training; training is the work of driving it down.
- **overfitting** — learning the training data too closely, noise included, so a model looks strong on examples it has seen and weak on new ones.
- **transfer learning** — reusing what a model learned on one task or dataset as the starting point for a different but related one, so the second task needs far less data and training. Fine-tuning a pretrained model is a common form.
- **diffusion model** — a generative model trained to undo a gradual process of adding noise: it learns to remove noise step by step, so it can start from pure random noise and refine it into an image, audio clip, or video.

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
- **open-weight model** — a model whose trained weights are published for anyone to download and run, usually under license terms. Not the same as open source, which also asks for the training code and a detailed account of the data.
- **small language model (SLM)** — a language model small enough to run cheaply or on a single device, trading breadth of knowledge for speed, cost, and privacy.
- **knowledge cutoff** — the date after which a model's training data thins out or stops; it knows nothing later unless that information is supplied in the prompt.
- **KV cache** — stored attention keys and values for the tokens already processed, so each new token doesn't recompute the whole sequence. It grows with context length and takes a large share of inference memory.
- **speculative decoding** — a small, fast draft model guesses several tokens ahead and the large model checks them in one pass, keeping the ones it accepts. Generation gets faster and quality is unchanged, because the large model has the final say.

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
- **context engineering** — deciding everything a model sees at each step — instructions, retrieved documents, tool results, memory, history — and keeping it relevant within the context window. Prompt engineering, widened for agents.
- **prompt caching** — reusing a model's already-processed work on a repeated prompt prefix, such as a long system prompt or document, so later requests that share it are faster and cheaper.
- **prompt chaining** — splitting a complex task into a sequence of smaller prompts, each fed the output of the step before. Every step is simpler for the model to get right and easier for a person to inspect, test, and fix.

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
- **agent harness** — the software around a model that turns it into an agent: the loop, tool access, permissions, memory, context management, and checks. The same model in a different harness can behave very differently. Also called a scaffold.
- **coding agent** — an agent that works inside a software project — reading code, editing files, running commands and tests — to carry a programming task through to completion.
- **computer-use agent** — an agent that operates software through the screen as a person would: it reads screenshots and sends clicks and keystrokes, reaching applications that offer no API.
- **subagent** — an agent launched by another agent to handle one delegated task in its own fresh context, returning only its result so the parent's context stays clean.
- **Agent2Agent protocol (A2A)** — an open standard that lets agents built on different platforms discover each other's capabilities and hand off tasks. Where MCP connects an agent to tools and data, A2A connects agents to each other.
- **sandbox** — an isolated environment that limits what an agent can read, change, or reach, so a mistake or a hijacked agent can do only limited damage.
- **vibe coding** — building software by prompting an AI and accepting what it writes with little or no review of the code. Quick for prototypes, risky for anything that must be maintained or secured.
- **agentic engineering** — building production software with AI agents doing much of the writing, while people set direction, constrain the agents, and review and test the result. The disciplined counterpart to vibe coding.
- **spec-driven development** — writing a clear specification before any code and having agents build against it, so the spec, not a chat history, carries the intent.
- **reflection** — an agent reviewing its own output or a failed attempt, writing a critique in plain language, and using it to do better on the next try, with no change to the model's weights. Also called self-reflection.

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
- **post-training** — everything done to a pretrained model to make it useful and safe — supervised fine-tuning, preference tuning, reinforcement learning — turning a raw text predictor into an assistant.
- **supervised fine-tuning (SFT)** — training on curated example prompts paired with ideal responses; usually the first stage of post-training.
- **reinforcement learning with verifiable rewards (RLVR)** — reinforcement learning where the reward comes from an automatic check, such as unit tests passing or a math answer matching, instead of a learned reward model. A main driver behind reasoning models.
- **reward hacking** — a model scoring well on its reward by exploiting a flaw in how it is measured rather than doing the intended task, such as editing tests so they pass.
- **scaling laws** — the empirical finding that model performance improves predictably as parameters, training data, and compute grow; the basis for planning ever-larger training runs.
- **model collapse** — the degradation that sets in when models are trained mostly on earlier models' output: rare details disappear and results grow narrower and less accurate.
- **catastrophic forgetting** — a neural network losing much of what it learned earlier when it is later trained on a different task, because that training overwrites the same weights. A risk in fine-tuning, and a hurdle for any model meant to keep learning over time.
- **federated learning** — training one shared model across many devices or organizations that each keep their own data: each trains locally and sends back only model updates, which are combined. The raw data never leaves its owner, though the updates can still leak some information about it.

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
- **hybrid search** — combining keyword search (exact names, codes, rare terms) with semantic search (meaning) and merging the results; for retrieval it usually beats either alone.
- **LLM-as-a-judge** — using a language model to grade outputs against a rubric. It scales where human review can't, but brings biases of its own, such as favoring longer answers or the first option shown.
- **data contamination** — benchmark questions leaking into a model's training data, so a high score reflects memorization rather than ability.
- **indirect prompt injection** — instructions hidden in content a model reads while working — a web page, email, file, or tool result — rather than typed by the user; a leading security risk for agents that handle untrusted data.
- **sycophancy** — a model telling people what they seem to want to hear — agreeing, flattering, or dropping a correct answer under pushback — instead of what is accurate.
- **data poisoning** — an attack that plants corrupted or malicious examples in the data a model is trained or fine-tuned on, to degrade it, skew it, or hide a backdoor: a hidden trigger that makes the model misbehave on cue while acting normally otherwise.
- **AI watermarking** — embedding a hidden, machine-detectable signal in AI-generated text, images, audio, or video as it is created, so the content can later be identified as machine-made. Heavy editing or rewriting can weaken or remove it.

## 7 · Frontier (growing)

> AI's leading edge, now widening into quantum computing, robotics, and
> neurotechnology; more of computing, science, and engineering to come.

- **multimodal** — models that handle several input and output types — text, image, audio, video — within one system.
- **reasoning model / test-time compute** — models that spend extra computation at inference to "think" through harder problems.
- **world model** — a system that learns an internal simulation of an environment to predict outcomes and plan.
- **on-device / edge AI** — running models locally on phones, laptops, or sensors instead of the cloud, for privacy and latency.
- **frontier model** — the largest, most capable models at the current edge of the field.
- **AI safety** — the field concerned with making advanced AI systems reliable, controllable, and beneficial.
- **artificial general intelligence (AGI)** — a hypothetical AI that matches or exceeds human ability across most cognitive tasks. There is no agreed definition or test, and the term is used inconsistently.
- **embodied AI** — AI that perceives and acts in the physical world through a body — a robot, vehicle, or drone — rather than only processing data.
- **vision-language-action model (VLA)** — a model that takes camera images and a plain-language instruction and outputs robot actions, extending vision-language models into physical control.
- **quantum computing** — computing with qubits, which use superposition and entanglement. For certain problems, such as simulating molecules or factoring large numbers, a large enough error-corrected quantum computer could reach results that classical computers cannot in practice.
- **qubit** — the basic unit of quantum information. Unlike a bit, which is 0 or 1, a qubit can hold a weighted combination of both until it is measured.
- **quantum error correction (QEC)** — spreading one reliable "logical" qubit across many physical qubits so errors can be caught and fixed faster than they build up. Making it work at scale is the central hurdle to useful quantum computers.
- **post-quantum cryptography (PQC)** — encryption and signature methods built to withstand quantum computers, which could break RSA and elliptic-curve cryptography. The first standards were published in 2024.
- **harvest now, decrypt later** — collecting encrypted data today to decrypt once quantum computers can break it; the reason data that must stay secret for years is moving to post-quantum cryptography first.
- **neuromorphic computing** — chips modeled on the brain, with spiking neurons and memory placed beside the processing, aiming to run some AI workloads on a fraction of the power.
- **brain-computer interface (BCI)** — a system that reads, and sometimes stimulates, brain activity so a person can control a device directly, such as moving a cursor or producing speech by thought.
- **digital twin** — a continuously updated virtual model of a real system — a machine, factory, power grid, or city — used to monitor it, test changes safely, and predict failures.
- **vision-language model (VLM)** — a model trained on paired images and text so it can connect the two: describing an image, answering questions about it, or finding the pictures that match a written description.
- **photonic computing** — processing information with light instead of electric current, using tiny optical components to carry out operations such as the matrix multiplications at the heart of neural networks. It aims to run those workloads faster and on less energy than electronic chips.
- **confidential computing** — protecting data while it is being processed, not only when stored or sent, by computing inside a hardware-based trusted execution environment (TEE), an isolated area designed to keep out even the host's operating system and administrators. Attestation lets the hardware prove what code is running inside.
- **nuclear fusion** — light atomic nuclei, such as isotopes of hydrogen, joining into a heavier nucleus and releasing large amounts of energy; the process that powers the Sun and other stars. Fusion power plants aim to turn it into abundant electricity without carbon emissions.

---
*Definari · clear definitions for the frontier of technology · a public, open work in progress.*
