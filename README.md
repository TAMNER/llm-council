# LLM Council

A customer wants a new importer by Monday. In testing, a single upload
created two orders. Would you release it on Friday?

I built Council to see which parts of a decision survive a second opinion.
Five panel members answer separately. Each gets the other replies without
author labels and picks out a strength and a weakness. The chair then explains
what they agree on, where they differ and what to do next.

<p>
  <img src="docs/council.png" width="360" alt="The release question with five panel members and a new piece of evidence to try">
</p>

## Try it offline

[Download the project](https://github.com/TAMNER/llm-council/archive/refs/heads/main.zip),
unzip it and open [index.html](index.html).
Choose **Run council**. Open a member’s answer to see their critique.
Then choose **New evidence** and rerun the same question after a successful
replay test. History keeps both decisions for comparison.

The two offline cases use [handwritten arguments](examples.js). Try swapping
the panel, withholding evidence or simulating a timeout. The examples use
the same [rounds](council.js) as live mode. The offline chair uses a simple
rule. It recommends a pilot only when the additional check has passed and
a majority of the available answers back a trial. No model runs in the browser.

## Ask your own question

Live mode is optional. It needs Node.js 22 or newer, an
[OpenRouter key](https://openrouter.ai/keys) and a model that accepts
[JSON output](https://openrouter.ai/docs/api/reference/overview).

In Bash, enter the key at the hidden prompt and paste a model ID when asked.
There are no npm packages to install.

```bash
read -rs -p 'OpenRouter key ' OPENROUTER_API_KEY
echo
read -r -p 'Model ID ' COUNCIL_MODELS
export OPENROUTER_API_KEY COUNCIL_MODELS
node server.js
```

Open [the local app](http://127.0.0.1:8181) and choose **Use live models**.
Review the question, brief and model list before sending. Stop the server
with Ctrl+C and run `unset OPENROUTER_API_KEY COUNCIL_MODELS` when finished.

- One model ID serves every seat in separate calls. For a mixed panel,
  set `COUNCIL_MODELS` to six comma-separated IDs, in seat order with the
  chair last. Changing a perspective keeps the model assigned to that seat.
- A complete run makes **11 requests**. Each allows up to 600 output tokens.
  Provider charges depend on the models and the text sent. There is no
  automatic retry. Set a spending limit on a dedicated key.
- The server listens on loopback and sends the key directly to OpenRouter.
  The confirmation applies to the exact text, panel and model list for five
  minutes and works once. Any local program can start its own review, so
  run this only on a machine you trust. Use invented details. The input check
  catches common contact details and long numbers, but it can miss private
  information. OpenRouter and the selected providers receive the submitted text.
- The browser keeps the last 20 decisions and your ratings in local storage.
  You can download a decision as JSON or delete it from History. If browser
  storage is unavailable, download any results you want before closing the page.

## What happens when something fails?

Each request has 30 seconds. A missing or malformed answer leaves an empty
seat. With fewer than two answers, the council stops. Otherwise the remaining
members review each other and a partial result says how many people replied.
If the chair fails, the answers stay visible and the app offers a fresh review
before another run.

The [local server](server.js) sends the question and brief to each member
without the other answers. It passes the text of peer answers to reviewers,
omitting the author's seat and model ID. A reply can still give its author
away. Members can repeat the same error, especially when they share a model.
Use the result as a list of arguments to check.

## Reproduce the checks

```bash
node --test test/*.test.js
```

The tests include a fake provider. They cover parallel answers, missing
critiques, timeouts, local history, the confirmation step and the provider
request format. To run the browser walkthrough with Python and Firefox,
use a virtual environment and run the following.

```bash
python -m pip install playwright
python -m playwright install firefox
python test/browser.py
python test/live_browser.py
```

The idea of a panel with a chair comes from Andrej Karpathy’s
[LLM Council](https://github.com/karpathy/llm-council). I wanted each
reviewer to challenge a specific argument instead of ranking the answers.
I built this standalone implementation with AI coding assistance.
[Sofia Sans](fonts/OFL.txt) is distributed under the SIL Open Font License.
