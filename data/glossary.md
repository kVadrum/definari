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
- **parameters / weights** — the numbers a model learns during training; a model's size is usually counted in them. The weights *are* what the model knows.
- **training vs inference** — training adjusts weights from data; inference runs the trained model to produce outputs. Training is far costlier.
- **gradient descent / backpropagation** — the learning loop: measure error, propagate it backward through the network, nudge weights to reduce it.
- **tensor** — a multi-dimensional array of numbers; the core data structure neural networks compute over.
- **GPU / TPU / accelerator** — specialized chips for the massively parallel matrix math that training and inference demand.
- **supervised / unsupervised / self-supervised** — learning from labeled data / from unlabeled structure / from labels the data generates about itself (how LLMs pretrain).
- **generative AI (GenAI)** — AI that creates new content — text, images, audio, video, code — rather than only classifying or scoring existing data.
- **reinforcement learning (RL)** — learning by trial and error: a system takes actions, receives rewards or penalties, and shifts its behavior toward whatever earns more reward.
- **loss function** — the score of how wrong a model's outputs are during training; training is the work of driving it down.
- **overfitting** — learning the training data too closely, noise included, so a model looks strong on examples it has seen and weak on new ones.
- **transfer learning** — reusing what a model learned on one task or dataset as the starting point for a different but related one, so the second task needs less data of its own. Fine-tuning a pretrained model is a common form.
- **diffusion model** — a generative model trained to undo a gradual process of adding noise: it learns to remove noise step by step, so it can start from pure random noise and refine it into an image, audio clip, or video.
- **feature** — an input variable that describes one item of data to a machine learning model, such as a patient's height or how often a word appears in a document. An item's features together form its feature vector.
- **label** — in supervised learning, the correct answer attached to an example in the data: the value a model learns to predict, such as spam or not spam for an email.
- **training set** — the portion of a dataset that a model learns from during training, kept separate from the validation and test sets that are used to check how well it does on data it has not seen.
- **validation set** — a portion of a dataset held back from training and used to catch overfitting and to tune a model's settings, such as its hyperparameters, before the final check on the test set.
- **test set** — a portion of a dataset held out from training and tuning, kept for the final evaluation of how well the finished model performs on data it has never seen.
- **classification** — a supervised learning task in which a model assigns each input to one of a fixed set of categories or classes, such as spam or not spam for an email, or which of several people a face belongs to.
- **regression** — in machine learning, a supervised learning task in which a model predicts a numeric value rather than a category, such as tomorrow's temperature or a person's height.
- **clustering** — an unsupervised learning task that automatically finds groupings in data, putting related items into the same group, or cluster, without labels that say what the groups should be.
- **k-means clustering** — a clustering method that splits data into a chosen number, k, of groups by alternating two steps: assign each point to its nearest group center, then move each center to the average of its points, until the centers barely move.
- **principal component analysis (PCA)** — a method for describing data with fewer dimensions: it finds the directions along which the data varies most, called principal components, each at right angles to the others, and describes each point by its position along the first few.
- **decision tree** — a model that makes a prediction by following a branching sequence of simple tests on an item's features, such as whether a value exceeds a threshold, down to a leaf that gives the answer; used for both classification and regression.
- **random forest** — a model made of many decision trees, each trained on a random sample of the data and choosing each split from a random subset of features, whose predictions are combined by voting or averaging.
- **gradient boosting** — a training method that builds a model by adding simple models, typically decision trees, one at a time, each fitted to reduce the remaining error, or loss, of the combination so far, in the manner of gradient descent.
- **support vector machine (SVM)** — a supervised learning method that classifies data by finding the boundary between two classes with the widest possible gap, or margin, to the nearest examples on either side, which are called support vectors. Variants also handle regression.
- **logistic regression** — a classification model that estimates the probability an input belongs to a class by passing a weighted sum of its features through the logistic, or sigmoid, function, which turns any number into a value between 0 and 1.
- **underfitting** — learning too little from the training data, often because the model is too simple to capture its real patterns, so it does poorly even on the examples it was trained on, not just on unseen ones. The opposite of overfitting.
- **bias-variance tradeoff** — the tension between two sources of model error: bias, from overly simple assumptions, and variance, from sensitivity to the particular training data. More complexity usually lowers bias but raises variance, though in large neural networks adding parameters can lower both.
- **regularization** — any technique that reduces overfitting, discouraging a model from fitting its training data too closely so that it does better on unseen data. A common form adds a penalty for large weights to the loss function.
- **cross-validation** — estimating how well a model does on unseen data by splitting the data into k parts, or folds, training k times with a different fold held out for testing each time, and averaging the k scores.
- **hyperparameter** — a setting chosen before training that controls how a model learns, such as the learning rate or how strongly to apply regularization, as opposed to the parameters the model learns from data.
- **learning rate** — a hyperparameter that sets how large a step gradient descent takes each time it adjusts a model's weights. Too small and training is slow; too large and it can overshoot the minimum of the loss and fail to settle.
- **Adam optimizer** — an optimization algorithm for training models that gives each weight its own adaptive step size, computed from running averages of its past gradients and of their squares. The name comes from adaptive moment estimation.
- **generative adversarial network (GAN)** — a generative model made of two networks trained against each other: a generator that produces synthetic samples and a discriminator that tries to tell them from real data. Each improves by trying to beat the other.
- **vision transformer (ViT)** — a transformer applied to images: the image is cut into a grid of small fixed-size patches, each patch is turned into a vector, and the resulting sequence is processed the way a transformer processes a sentence's tokens.
- **residual connection** — a shortcut that adds the input of a block of layers directly to its output, so the block only has to learn a correction to it. It makes very deep networks easier to train.
- **layer normalization** — a technique that rescales the values in a network layer using their own mean and variance across that layer, computed separately for each example. It can shorten training and steady the internal dynamics of recurrent networks.
- **encoder-decoder architecture** — a model built in two parts: an encoder that reads an input sequence of any length and condenses it into an internal representation, and a decoder that generates an output sequence from that representation, one token at a time.
- **dropout** — a training technique that randomly switches off a share of a neural network's neurons at each step, so they cannot depend too heavily on one another, which reduces overfitting. At inference, every neuron is used.
- **autoencoder** — a neural network trained to reproduce its own input: an encoder compresses each input into a smaller internal representation, and a decoder rebuilds the input from it. It learns useful representations of data without labels.
- **variational autoencoder (VAE)** — an autoencoder whose encoder maps each input to a probability distribution over a hidden (latent) space rather than a single point. Decoding points sampled from that space generates synthetic data.
- **logits** — the raw scores a model outputs, one for each possible class or, in a language model, each possible next token, before a function such as softmax turns them into probabilities.
- **softmax** — a function that turns a list of raw scores into probabilities: it exponentiates each score and divides by the total, so every result lies between 0 and 1 and they sum to 1. Larger scores get larger shares.
- **activation function** — the nonlinear function each neuron applies to the weighted sum of its inputs to produce its output. Without it, a network of many layers would be no more capable than a single layer.
- **epoch** — one complete pass of training over the whole training dataset, by the end of which the model has seen every example once. Training length is often measured in epochs.
- **recurrent neural network (RNN)** — a neural network for sequences that processes one element at a time, feeding its own earlier state back in as input, so each step carries a memory of what came before.
- **long short-term memory (LSTM)** — a recurrent neural network with a separate memory cell and learned gates that decide what to add, keep and discard, so it can carry information across longer stretches of a sequence than a simple recurrent network.
- **convolutional neural network (CNN)** — a neural network designed for image data, in which small learned filters slide across the input, each detecting a local pattern wherever it appears. Reusing the same filters everywhere keeps the number of weights small.
- **Markov decision process (MDP)** — a mathematical model of sequential decisions: states, actions, the probability that each action leads from one state to another, and the reward it earns. What happens next depends only on the current state and action.
- **policy (reinforcement learning)** — the rule an agent follows to choose an action in each state, either picking one action per state or assigning a probability to each possible action. Reinforcement learning searches for one that maximizes long-run reward.
- **Q-learning** — a reinforcement learning method that learns, by trial and error, how much long-run reward each action is worth in each state, with no model of the environment. It can learn the optimal policy even while taking suboptimal or random actions.
- **exploration–exploitation tradeoff** — the choice a learner faces between trying actions to learn more about them (exploration) and taking the action its estimates favor to collect reward (exploitation). Too little exploration can lock in a poor choice; too much wastes reward.
- **imitation learning** — learning to act like an expert from demonstrations of what the expert did, rather than from a reward signal, usually either by copying its actions directly, as in behavior cloning, or by inferring the reward it was pursuing.
- **self-play** — a training method in which an agent learns by playing against copies or earlier versions of itself, so it can learn without human opponents or recorded games.
- **floating-point operations (FLOPs)** — a count of basic arithmetic operations, such as single additions or multiplications, used to measure how much computation training or running a model takes. Not the same as FLOP/s or FLOPS, a per-second rate that measures hardware speed.
- **machine learning operations (MLOps)** — a set of practices for getting machine learning models into production and keeping them reliable there: versioning data and models, automating training and deployment, monitoring performance, and retraining as needed.
- **entropy** — in information theory, a measure of how unpredictable an uncertain outcome is, given the probabilities of its possible values: the average information, often counted in bits, that learning the outcome provides. It is highest when all values are equally likely.
- **cross-entropy** — a measure of the difference between two probability distributions: the average surprise of a model that expects one distribution when outcomes actually follow the other. It is a common loss for training classifiers, scoring predicted probabilities against the true labels.
- **Kullback–Leibler divergence (KL divergence)** — a measure of how one probability distribution differs from another: the average extra cost of encoding outcomes with the second when they actually follow the first. Also called relative entropy, it is never negative and is not symmetric.
- **gradient** — the vector of a function's partial derivatives, each measuring how the output changes as one input changes alone. It points in the direction in which the function increases fastest, so gradient descent steps the opposite way.
- **chain rule** — in calculus, the rule for differentiating a function built by applying one function to the output of another: the derivatives of the pieces multiply. Backpropagation applies it repeatedly to compute a neural network's gradients layer by layer.
- **convex optimization** — minimizing a convex function, whose graph never rises above a straight line joining two of its points, over a convex set of allowed solutions, one containing the line between any two of its points. Every local minimum is then global.
- **convexity** — the property of a set that contains the whole straight line between any two of its points, or of a function whose graph never rises above the straight line joining any two points on it.
- **constrained optimization** — finding the values of variables that minimize or maximize an objective function while meeting explicit conditions on those variables, called constraints, which can range from simple bounds to systems of equations and inequalities.
- **Lagrange multipliers** — variables, one per constraint, used when optimizing a function subject to constraints: the constraints are added to the function as a weighted sum, forming the Lagrangian, and each multiplier is a weight setting how heavily breaking its constraint is penalized.
- **AI system** — in AI policy and regulation, a machine-based system that, for explicit or implicit objectives, infers from the input it receives how to generate outputs, such as predictions, content, recommendations or decisions, that can influence physical or virtual environments.
- **algorithm** — a computable set of steps for solving a problem or achieving a desired result, such as sorting a list, suited to being carried out by a computer.
- **connectionism** — an approach in cognitive science that seeks to explain intellectual abilities with artificial neural networks, models built from many simple, highly interconnected neuron-like units, rather than with formal rules applied to sentence-like symbols, as the classical approach does.
- **correlation** — a statistical relationship between two variables, usually measured by a correlation coefficient from -1 to +1: values near either end mean a strong linear relationship, values near 0 little or no linear one. It does not imply causation.
- **curse of dimensionality** — the difficulties that arise as data gains more dimensions, or features: the data needed to learn can grow exponentially with the dimension, and points tend to lie far apart at similar distances, undermining methods that rely on the closest examples.
- **density estimation** — reconstructing, from a set of observed data points, the probability density function that generated them, which describes how probability is spread across possible values. A histogram is a simple estimate; kernel density estimation gives a smooth one.
- **empirical risk minimization (ERM)** — a learning principle that picks the model with the lowest average loss on the training data, its empirical risk, as a stand-in for its error on unseen data, which cannot be measured directly. Without care, it can overfit.
- **frame (knowledge representation)** — in knowledge representation, a data structure describing a stereotyped object or situation, such as a living room or a birthday party, with slots for its parts and attributes that are filled with specific values or with defaults.
- **linear algebra** — the branch of mathematics that studies vectors and linear maps, functions on vectors that preserve addition and scaling, often written as matrices. Machine learning uses it to express computations such as a network layer's weighted sums.
- **Markov chain** — a random process that moves step by step among a set of states, where the probability of each move depends only on the current state, not on the states the process passed through before.
- **matrix calculus** — the extension of calculus to functions of vectors and matrices: rules for taking derivatives with respect to many variables at once, arranged as vectors and matrices. Neural networks are trained using such derivatives of a loss function.
- **maximum likelihood estimation (MLE)** — a method for estimating a statistical model's parameters by choosing the values under which the observed data are most probable. In regression, minimizing squared error is equivalent to it when the errors are assumed to be normally distributed.
- **model** — in machine learning, a mathematical function, with adjustable parameters set by training on data, that turns inputs into outputs such as predictions. The word also names the trained artifact itself: its structure plus its learned parameter values.
- **nonparametric model** — a model that cannot be described by a fixed, finite set of parameters: the amount of information it keeps about its training data grows as the data grows. Despite the name, it has parameters, in principle infinitely many.
- **norm** — a function that measures a vector's length, or magnitude, as a nonnegative number: zero only for the zero vector, scaling in proportion when the vector is scaled, and never larger for a sum of vectors than their lengths added.
- **optimization** — finding the values of variables that make a function, the objective, as small or as large as possible, often within constraints on those values. Training a machine learning model uses it to reduce a loss function on the training data.
- **parametric model** — a model with a fixed, finite number of parameters: once they are fitted to the training data, they capture everything the model uses to make predictions, so the data itself need not be kept. Linear regression is an example.
- **probability density function (PDF)** — a function describing a continuous random quantity as a curve: the area under it between two values is the probability of falling between them, and the whole area is 1. Its height is not a probability, and can exceed 1.
- **probability distribution** — a description of how likely each possible value of a random quantity is: separate values each get a probability, together summing to 1; for continuous values, the area under a curve over an interval gives the probability.
- **random variable** — a quantity whose value depends on the outcome of a random experiment, such as the number of heads in ten coin tosses; formally, a function that assigns a number to each possible outcome.
- **representation learning** — learning, from data, how to represent it, for example as feature vectors, so that useful information is easier to extract when building classifiers or other predictors, with less reliance on features designed by hand.
- **semi-supervised learning** — training a model on data in which only some examples are labeled, typically few labeled and many unlabeled, to learn more than the labels alone allow. Unlabeled data can hurt when the method's assumptions do not fit the problem.
- **singular value decomposition (SVD)** — a factorization that writes any matrix as the product of three matrices: two orthogonal matrices, whose columns are perpendicular unit vectors, with a diagonal matrix of scaling factors, the singular values, between them.
- **vector space** — a set of objects, called vectors, that can be added and multiplied by numbers, called scalars, with every result staying in the set and both operations following natural algebraic rules, such as addition giving the same answer in either order.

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
- **byte-pair encoding (BPE)** — a method for building a tokenizer's vocabulary: starting from single characters, it repeatedly merges the most frequent adjacent pair of symbols into a single symbol, for a chosen number of merges. Rare words then split into known pieces.
- **multi-head attention** — a form of attention that runs several attention operations, called heads, side by side, each with its own learned weights, so each can focus on a different kind of relationship between tokens; their results are combined.
- **positional encoding** — information about each token's position in a sequence, given to a transformer because it has no other built-in sense of word order. It can be learned, computed from a fixed formula, or applied inside attention itself.
- **beam search** — a decoding method that, at each step, extends several candidate outputs by one token and keeps only a fixed number, the beam width, of the highest-scoring results, instead of committing to the single likeliest token.
- **grouped-query attention (GQA)** — a variant of multi-head attention in which groups of heads share one set of keys and values instead of each having its own, shrinking the KV cache and speeding up generation while quality can stay close to full multi-head attention.
- **rotary position embedding (RoPE)** — a positional encoding that rotates the vectors attention compares by angles set by each token's position, so the position information in an attention score depends only on where the two tokens sit relative to each other.
- **state space model (SSM)** — a sequence model built on equations used in control theory: each input updates a hidden state that is read out as the output, with parameters learned from data. It offers an alternative to the transformer for long sequences.
- **continuous batching** — processing many requests to a language model together as a batch, letting each request join or leave after any single generation step instead of holding the whole batch until its longest request finishes. Also called iteration-level batching.
- **time to first token (TTFT)** — the delay between sending a request to a language model and receiving the first token of its reply, which includes the time spent processing the prompt. Interactive uses such as chatbots aim to keep it low.
- **pruning** — shrinking a neural network by removing parameters judged unimportant, such as individual connections, so it needs less memory and computation. Retraining the remaining weights afterward can preserve accuracy.
- **model routing** — choosing, for each query, which of several separately trained models should answer it, often weighing a stronger, costlier model against a weaker, cheaper one to balance response quality and cost.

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
- **prompt chaining** — splitting a complex task into a sequence of smaller prompts, each fed the output of the step before. Each step can be easier for the model to get right, and for a person to inspect, test, and fix.
- **GraphRAG** — retrieval-augmented generation that retrieves from a graph of entities and their relationships, such as a knowledge graph built from the source documents, rather than from separate text passages alone, so answers can draw on connections across the material.
- **tree of thoughts (ToT)** — a problem-solving method for language models that explores several reasoning paths as a branching tree, with the model judging its own intermediate steps and looking ahead or backtracking when needed, instead of following one chain of thought.
- **self-consistency** — a technique that has a model answer the same question several times along different chains of reasoning, then takes the majority answer, rather than trusting a single response.
- **prompt template** — a reusable prompt written with placeholders, such as a slot for a user's question or a document, that are filled in with specific values each time to produce the actual prompt sent to a model.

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
- **reflection** — an agent reviewing its own output or a failed attempt, writing a critique in plain language, and using it to guide the next try, with no change to the model's weights. Also called self-reflection.
- **task decomposition** — planning a complex task by breaking it into simpler subtasks, each solved separately, sometimes by a different prompt or model. Agents can split the whole task up front or interleave splitting with doing the work.
- **AGENTS.md** — a Markdown file kept in a software repository that gives coding agents project-specific instructions, such as build and test commands and code style. It is an open format read by many agent tools, described as a README for agents.
- **deep research agent** — an agent that researches a complex question over many steps: it plans, searches the web and retrieves documents in repeated rounds, reasons over what it finds, and writes a structured report that cites its sources.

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
- **proximal policy optimization (PPO)** — a reinforcement learning algorithm that alternates between collecting experience and several passes of policy updates on it, using a clipped objective that discourages large changes to the policy in any one update. It is used in RLHF.
- **continual learning** — training a model on tasks or data that arrive over time, so it keeps acquiring, updating and building on knowledge instead of learning once and stopping. It is limited by catastrophic forgetting.
- **curriculum learning** — training a model on examples ordered from easy to hard, rather than presented at random, so it meets simpler concepts before more complex ones. It aims to speed up training and improve results on unseen data.
- **mixed-precision training** — training a model with much of the arithmetic and storage in a lower-precision number format, such as 16-bit floating point, while keeping precision-sensitive parts, like a master copy of the weights, at 32-bit. It saves memory and can speed training.
- **model merging** — combining several trained models, usually sharing one architecture, into a single model by operating directly on their weights, such as averaging them. It aims to unite their abilities without the original training data or costly retraining.
- **machine unlearning** — removing the influence of specific training data from a trained model, so it behaves as if that data had never been used, ideally faster than retraining from scratch. It serves privacy requests and the removal of poisoned or incorrect data.
- **outer alignment** — the problem of making the objective an AI system is trained on, such as its reward or loss function, match what its designers actually intend. It pairs with inner alignment, a split some researchers criticize as ambiguous.
- **inner alignment** — the problem of making the goal a trained AI system pursues match its training objective, rather than a proxy that fit training but diverges elsewhere. Usage varies; the narrow sense covers only models that are themselves optimizers.
- **scalable oversight** — the problem of, and methods for, supervising AI systems and giving them accurate feedback when people cannot easily check their work, because checking is too costly to do often or the system may outperform its human supervisors.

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
- **indirect prompt injection** — instructions hidden in content a model reads while working — a web page, email, file, or tool result — rather than typed by the user. Any agent that reads untrusted data is exposed to it.
- **sycophancy** — a model telling people what they seem to want to hear — agreeing, flattering, or dropping a correct answer under pushback — instead of what is accurate.
- **data poisoning** — an attack that plants corrupted or malicious examples in the data a model is trained or fine-tuned on, to degrade it, skew it, or hide a backdoor: a hidden trigger that makes the model misbehave on cue while acting normally otherwise.
- **AI watermarking** — embedding a hidden, machine-detectable signal in AI-generated text, images, audio, or video as it is created, so the content can later be identified as machine-made. Heavy editing or rewriting can weaken or remove it.
- **differential privacy** — a mathematical guarantee that an analysis's results are about as likely whether or not any one person's data is included, limiting what they reveal about anyone. It is usually achieved by adding random noise, at some cost in accuracy.
- **membership inference attack** — an attack that tries to determine whether a particular record was part of a model's training data, usually by querying the model; success can expose private facts, such as someone's inclusion in a medical study.
- **adversarial example** — an input altered with a small, deliberately chosen change, often too slight for a person to notice, that makes a model produce a wrong output, such as an image classifier mislabeling a picture that looks unchanged.
- **model inversion attack** — an attack that uses access to a trained model to reconstruct sensitive information about its training data, such as a recognizable image of someone's face from a face-recognition model given only their name.
- **AI control** — safety measures designed to stop an AI system from causing harm even if it is misaligned and deliberately trying to subvert them, such as trusted models or people monitoring its actions, rather than relying on the system being aligned.
- **accuracy** — in machine learning, the share of a model's predictions that are correct. It can mislead when one category is much rarer than the others: a model that never predicts the rare category can still score near 100 percent.
- **precision** — in machine learning, the share of the items a model labels as positive that really are positive: of everything it flagged, how much was right. It rises as false alarms fall, and often trades off against recall.
- **recall** — in machine learning, the share of the truly positive items that a model correctly labels as positive: of everything it should have found, how much it found. Also called the true positive rate; it often trades off against precision.
- **F1 score** — a single score that combines precision and recall as their harmonic mean, an average pulled toward the lower of the two, so a model must do well on both to score well. It ranges from 0 to 1.
- **confusion matrix** — a table comparing a classification model's predictions with the true labels: each cell counts the items of one actual category that were predicted as a given category. Accuracy, precision and recall can all be computed from it.
- **receiver operating characteristic (ROC) curve** — a graph of a classification model's true positive rate (real positives caught) against its false positive rate (negatives wrongly flagged) as the cutoff for calling an item positive varies. The area under it, AUC, condenses it into one number.
- **BLEU** — a metric that scores machine-translated text by what share of its word sequences (n-grams) also appear in human reference translations, with a penalty for output that is too short. The name stands for Bilingual Evaluation Understudy.
- **ROUGE** — a set of metrics that judge a machine-written summary by its overlap with one or more human-written reference summaries, counting shared units such as words, word sequences and word pairs. The name stands for Recall-Oriented Understudy for Gisting Evaluation.
- **pass@k** — a measure for code generation: the model produces k candidate programs per problem, a problem counts as solved if any of them passes its automated unit tests, and the score is the share of problems solved.
- **calibration** — in machine learning, how closely a model's stated confidence matches how often it is actually right: of the predictions a well-calibrated model makes with 80 percent confidence, about 80 percent are correct.
- **term frequency–inverse document frequency (TF-IDF)** — a score for how important a word is to one document in a collection that rises the more often the word appears there and falls the more documents contain it, so words found everywhere count for little.
- **BM25** — a ranking formula for keyword search, from the TF-IDF family, that scores a document by how often it contains the query's words and how rare those words are, with diminishing credit for repeats and an adjustment for document length.
- **inverted index** — a data structure behind keyword search that maps each word or term to a list of the documents containing it, often with counts or positions, so the documents matching a query's words can be found quickly.
- **cosine similarity** — a measure of how alike two vectors are that depends only on the angle between them, not their lengths: 1 when they point the same way, 0 at right angles, -1 when opposite. A standard way to compare embeddings.
- **knowledge graph** — a graph of data built to accumulate and convey knowledge about the real world: its nodes stand for things of interest, called entities, and the links between nodes, called edges, stand for the relationships among them.

## 7 · Frontier (growing)

> The edge of AI and the fields beside it: quantum computing, robotics,
> neurotechnology, computing hardware, energy, and computer security.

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
- **quantum error correction (QEC)** — spreading one reliable "logical" qubit across many physical qubits so errors can be caught and fixed faster than they build up. Large, reliable quantum computers depend on making it work at scale.
- **post-quantum cryptography (PQC)** — encryption and signature methods built to withstand quantum computers, which could break RSA and elliptic-curve cryptography. The first standards were published in 2024.
- **harvest now, decrypt later** — collecting encrypted data today to decrypt once quantum computers can break it; the reason data that must stay secret for years is moving to post-quantum cryptography first.
- **neuromorphic computing** — chips modeled on the brain, with spiking neurons and memory placed beside the processing, aiming to run some AI workloads on a fraction of the power.
- **brain-computer interface (BCI)** — a system that reads, and sometimes stimulates, brain activity so a person can control a device directly, such as moving a cursor or producing speech by thought.
- **digital twin** — a continuously updated virtual model of a real system — a machine, factory, power grid, or city — used to monitor it, test changes safely, and predict failures.
- **vision-language model (VLM)** — a model trained on paired images and text so it can connect the two: describing an image, answering questions about it, or finding the pictures that match a written description.
- **photonic computing** — processing information with light instead of electric current, using tiny optical components to carry out operations such as the matrix multiplications at the heart of neural networks. It aims to run those workloads faster and on less energy than electronic chips.
- **confidential computing** — protecting data while it is being processed, not only when stored or sent, by computing inside a hardware-based trusted execution environment (TEE), an isolated area designed to keep out even the host's operating system and administrators. Attestation lets the hardware prove what code is running inside.
- **nuclear fusion** — light atomic nuclei, such as isotopes of hydrogen, joining into a heavier nucleus and releasing large amounts of energy; the process that powers the Sun and other stars. Fusion power plants aim to turn it into electricity.
- **quantum annealing** — a method for optimization problems that encodes the solution as the lowest-energy state of a quantum system, then slowly reduces the quantum fluctuations that let it hop between states, so it can settle into that solution.
- **trapped-ion quantum computing** — an approach to quantum computing that stores each qubit in the internal energy states of a single charged atom (ion) held in a trap. Lasers or microwaves control the ions, whose shared motion links them for multi-qubit gates.
- **superconducting qubit** — a qubit made from a small, nanofabricated superconducting circuit that behaves like an artificial atom: a Josephson junction, a nonlinear circuit element, spaces its energy levels unevenly so two can serve as the qubit's states.
- **sim-to-real transfer** — training a robot's behavior in simulation, where data is cheap and mistakes are safe, then carrying it over to a physical robot, using techniques such as randomizing the simulation to close the reality gap between simulated and real worlds.
- **soft robotics** — the design, fabrication and control of robots built from flexible, deformable materials rather than rigid links and joints. Often inspired by nature, such robots aim to be more adaptable and safer than rigid ones.
- **electroencephalography (EEG)** — recording the brain's electrical activity through electrodes placed on the scalp, which pick up voltage changes produced by large groups of neurons firing together. It is noninvasive.
- **optogenetics** — a technique that makes chosen neurons respond to light by genetically engineering them to produce light-sensitive proteins (opsins), so researchers can switch their activity on or off with light, down to millisecond timing.
- **world action model (WAM)** — a model that controls a robot by predicting the future state of its surroundings, for example as video frames, and generating its actions from or alongside that prediction, rather than mapping observations directly to actions or only forecasting outcomes.

---
*Definari · clear definitions for the frontier of technology · a public, open work in progress.*
