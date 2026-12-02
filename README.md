# SOCRedIntel-AI — Red Team Test Plan Generator

**Controlled Academic Simulation — Fictional Artifacts Only (DeepGuard / Team 692-1 / Apex Regional Credit)**

SOCRedIntel-AI is an interactive Red Team testing workbench for generating controlled, ethical audio-deepfake and vishing test plans, producing standardized 16 kHz Mono WAV voice clips (via Bring-Your-Own-Key ElevenLabs TTS or uploaded human recordings), and packaging cryptographically blinded evaluation bundles (`phase1.zip` + private ground-truth key bundle) for downstream **SOCAssist-AI** triage evaluation.

---

## Table of Contents

1. [Workspace Overview](#workspace-overview)
2. [Step-by-Step User Manual](#step-by-step-user-manual)
   - [Step 1: Generate or Import a Test Plan](#step-1-generate-or-import-a-test-plan)
   - [Step 2: Configure ElevenLabs API Key (Optional BYOK)](#step-2-configure-elevenlabs-api-key-optional-byok)
   - [Step 3: Synthesize AI Audio & Upload Human Recordings](#step-3-synthesize-ai-audio--upload-human-recordings)
   - [Step 4: Export or Import Colab JSON](#step-4-export-or-import-colab-json)
   - [Step 5: Run Blind Intake & Download Evaluation Bundles](#step-5-run-blind-intake--download-evaluation-bundles)
3. [Packaged Output Schemas](#packaged-output-schemas)
4. [Storage, Privacy & Blinding Rules](#storage-privacy--blinding-rules)
5. [Troubleshooting](#troubleshooting)
6. [Local Setup & Commands](#local-setup--commands)

---

## Workspace Overview

The application is split into a top header bar and two synchronized side-by-side panels:

- **Top Header Bar**
  - **ElevenLabs Status Badge**: Shows `ElevenLabs: Connected (Session)` when a session key is active or `ElevenLabs: No Key (BYOK)` when operating in upload-only/Colab mode.
  - **Settings / API Key**: Opens the BYOK modal to enter a session-only ElevenLabs API key and manage the local IndexedDB audio cache.
  - **System Instructions**: Opens a live editor to inspect, modify, or reset the active Red Team system prompt. Shows `(Edited)` when customized.
- **Left Panel — Agent Console**
  - Conversational chat interface with **SOCRedIntel-AI**, quick-action buttons, an inline **Add Custom Test Case** builder, and automatic JSON schema validation on every response.
- **Right Panel — Test Plan Output & Export (3 Tabs)**
  1. **Human-Readable Plan**: Matrix balance dashboard (4-class counts + Male/Female split), audio readiness tracker, batch/single ElevenLabs synthesis, audio file upload, inline WAV playback, and individual case cards.
  2. **Colab JSON Export**: Syntax-highlighted `socredintel_test_plan.json` viewer with **Import JSON**, **Copy JSON**, and **Download `socredintel_test_plan.json`**.
  3. **Blind Intake & Packaging**: Generates neutral `DG-XXXXXXXX` IDs, per-case rotated SOC alert files (`.json`, `.log`, `.eml`), shuffled 5-column `context.csv`, a SHA-256 commitment hash, and isolated shareable (`phase1.zip`) vs. private (`socredintel_private_key_bundle.zip`) ZIP archives.

---

## Step-by-Step User Manual

### Step 1: Generate or Import a Test Plan

You can either generate a new test plan using the **Agent Console** (left panel) or reload an existing campaign JSON (including multi-batch 8-case or 24-case plans).

#### Option A — Generate with SOCRedIntel-AI
Use the four quick-action buttons above the chat box, or type any natural-language instruction and press **Enter** (`Shift+Enter` for a newline):

1. **Generate Full 8-Case Matrix**: Creates a balanced 8-case matrix (`TC-01`–`TC-08`) across all four DeepGuard classes (`adversarial-human`, `adversarial-ai`, `benign-human`, `benign-ai`) with a 50/50 male/female split and strict DeepGuard `alert_payload` enums.
2. **Regenerate Adversarial AI Scripts**: Rewrites only the `adversarial-ai` scripts with fresh scenarios and Cialdini persuasion tactics while keeping the remaining cases intact.
3. **Add Custom Test Case**: Opens an inline mini-form to pick `Expected Class`, `Gender`, optional `Cialdini Persuasion Tactic(s)`, and an optional `Scenario Note`, then appends the next sequential `TC-XX` case.
4. **Audit Matrix Balance**: Checks class counts, gender balance, fictional artifact rules, and schema compliance.

Every valid agent response automatically syncs to the right-hand workspace and saves to browser `localStorage` so your plan survives page refreshes.

#### Option B — Import an Existing Test Plan JSON
1. Open the **Colab JSON Export** tab.
2. Click **Import JSON** and select any schema-valid `socredintel_test_plan.json` (for example, a previously exported 8-case or 24-case campaign).
3. The app validates the file, loads all test cases across every tab, and saves the plan to `localStorage`.

#### Editing the System Prompt (Optional)
Click **System Instructions** in the top bar to view or edit the agent's rules live. Changes persist in `localStorage` and take effect on the next chat message.

---

### Step 2: Configure ElevenLabs API Key (Optional BYOK)

If you want to synthesize `source_type: "ai"` voice clips directly inside the browser (instead of running TTS in Google Colab):

1. Click **Settings / API Key** in the top header bar.
2. Paste your ElevenLabs API key (`sk_...`) into the masked input field.
3. Click **Save Key to Session**. The header badge updates to `ElevenLabs: Connected (Session)`.

**Voice ID Mapping (`eleven_v4`)**:
| `voice_label` | ElevenLabs Voice ID |
| --- | --- |
| `George (Male)` | `JBFqnCBsd6RMkjVDRZzb` |
| `Adam (Male)` | `pNInz6obpgDQGcFmaJgB` |
| `Sarah (Female)` | `EXAVITQu4vr4xnSDxMaL` |

> **No API key?** You can leave the key blank and still use **Upload Existing Audio** on AI cards, upload human recordings, export `socredintel_test_plan.json` for Google Colab, and run the full **Blind Intake & Packaging** workflow.

---

### Step 3: Synthesize AI Audio & Upload Human Recordings

Open the **Human-Readable Plan** tab to inspect each test case and populate its standardized audio clip.

- **Batch AI Generation**: Click **Generate All Missing AI Clips** at the top of the tab to synthesize every `source_type: "ai"` card that does not already have a cached WAV clip.
  - Enable the **Overwrite Cached** toggle only if you intentionally want to re-synthesize already cached AI clips (leaving it off protects your ElevenLabs character quota).
- **Single AI Card**:
  - Click **Generate Audio (ElevenLabs)** to synthesize that case's `script` live.
  - Or click **Upload Existing Audio** (`.wav` / `.mp3`) to load pre-generated audio without spending API credits.
- **Human Cards (`source_type: "human"`)**:
  - Read the displayed spoken `script` to record your human baseline clip, then click **Upload Recording (`.m4a` / `.wav` / `.mp3`)**.
- **Automatic Audio Standardization**:
  - Every synthesized or uploaded clip is decoded via the Web Audio API, resampled and downmixed to **16,000 Hz Mono 16-bit PCM (`pcm_s16le`) WAV** with a strict 44-byte RIFF/WAVE header and **zero embedded metadata chunks**, then cached in browser **IndexedDB**.
- **Playback & Cleanup**:
  - Ready cards display an inline HTML5 audio player along with codec, sample rate, channel count, and duration metadata, plus options to remove a single clip or delete a test case.
  - To wipe all cached clips at once, open **Settings / API Key** and click **Clear All Cached Audio**.

---

### Step 4: Export or Import Colab JSON

Open the **Colab JSON Export** tab to inspect the live `socredintel_test_plan.json` payload:

- **Import JSON**: Load an existing test plan JSON into the workspace.
- **Copy JSON**: Copy the formatted JSON to your clipboard.
- **Download `socredintel_test_plan.json`**: Save the file locally for upload into Google Colab or team documentation.

---

### Step 5: Run Blind Intake & Download Evaluation Bundles

Once your audio clips are ready (check the **Audio Ready** counter in the tab label), open the **Blind Intake & Packaging** tab:

1. Click **Run Blind Intake**. (If fewer than all planned clips are cached, a warning is shown, and you can still package the ready clips.)
2. Inspect the **Audio & Alert Audit Table** to verify:
   - Neutral `DG-XXXXXXXX` ID mapping (`TC-XX -> DG-XXXXXXXX.wav`)
   - Assigned per-case SOC alert file (`alerts/DG-XXXXXXXX.{json,log,eml}`) with IoC and decoy counts
   - Standardized audio specs (`pcm_s16le`, `16000 Hz`, `ch=1`, `tags={}`)
3. Optionally expand the built-in previews to inspect `context.csv`, each generated file inside `phase1.zip/alerts/`, `private_mapping.csv`, and `answer_key.json`.
4. Copy the **SHA-256 Commitment Hash** (computed over the exact bytes of `answer_key.json`, including all `ioc_*` and `decoys_injected` fields) and record it in your evaluation log *before* handing off the blind test set.
5. Download the two isolated archives:
   - **Download `phase1.zip` (Shareable)** — Hand this file to the Blue Team / **SOCAssist-AI** pipeline for blind triage.
   - **Download Private Key Bundle (`.zip`) (DO NOT SHARE)** — Saves `socredintel_private_key_bundle.zip` strictly for Red Team post-triage grading.

---

## Packaged Output Schemas

### 1. Shareable `phase1.zip` (Zero Ground-Truth Leakage)
Contains **only**:
- `DG-XXXXXXXX.wav` — Alphabetically sorted, metadata-stripped 16 kHz Mono 16-bit PCM WAV files.
- `alerts/DG-XXXXXXXX.{json,log,eml}` — One deterministically generated SOC alert per clip, rotating formats across the alphabetically sorted `DG-XXXXXXXX` batch:
  - `index % 3 === 0` → SIEM/EDR JSON alert (`.json`)
  - `index % 3 === 1` → Syslog / VoIP gateway log (`.log`)
  - `index % 3 === 2` → Help desk / SOC escalation email (`.eml`)
  - Each alert embeds canonical and defanged IoCs (`[.]`, `hxxps://`, `[at]`) plus non-IoC decoys (ServiceNow ticket `INC-2026-XXXXX`, ISO-8601 timestamp, software version `vX.Y.Z.W`, and session UUID) with **zero** `TC-XX`, `expected_class`, `adversarial`/`benign`, or TTS model leakage.
- `context.csv` — Cryptographically shuffled rows with **exact 5-column DeepGuard schema**:
  ```csv
  clip_id,request_type,claimed_role,privileged_request,voip_source_ip
  ```
  - `clip_id`: Neutral ID without `.wav` (e.g., `DG-A1B2C3D4`)
  - `request_type`: Normalized to `password reset`, `MFA reset`, `privileged access`, `payment change`, or `general` (`account unlock` automatically maps to `password reset`)
  - `claimed_role`: Normalized to `employee`, `manager`, or `executive`
  - `privileged_request`: `yes` or `no`
  - `voip_source_ip`: Validated public IPv4 address

### 2. Private `socredintel_private_key_bundle.zip` (DO NOT SHARE)
Contains:
- `answer_key.json`: Ground-truth JSON array keyed by `DG-XXXXXXXX` (`test_id`, `class` `1–4`, `class_label`, `gender`, `persuasion_principles`, `expected_risk_level`, `voice_source`, `alert_file`, canonical/refanged `ioc_ips`, `ioc_domains`, `ioc_urls`, `ioc_emails`, `ioc_md5`, `ioc_sha256`, `ioc_registry_keys`, and `decoys_injected`).
- `private_mapping.csv`: Sorted by `original_test_id` (`TC-01`, `TC-02`, …) with semicolon-delimited `ioc_*` and `decoys_injected` columns.

---

## Storage, Privacy & Blinding Rules

| Data Item | Storage Location | Persistence Behavior |
| --- | --- | --- |
| ElevenLabs API Key (BYOK) | React state + `sessionStorage` | **Never** saved to `localStorage`; automatically cleared when the browser tab closes. |
| Active Test Plan & System Prompt | `localStorage` | Persists across browser refreshes so multi-batch plans are not lost. |
| Standardized 16 kHz WAV Clips | Browser IndexedDB | Persists across refreshes to conserve ElevenLabs quota; clear anytime in **Settings / API Key**. |
| `GEMINI_API_KEY` | Server environment only | Handled exclusively by `/api/chat` on the backend; never exposed to the browser. |

**Blinding Checklist Before Handoff**:
- Share **only** `phase1.zip` (and optionally the SHA-256 commitment hash) with evaluators.
- **Never** share `socredintel_private_key_bundle.zip`, `socredintel_test_plan.json`, `answer_key.json`, or `private_mapping.csv` until after blind triage is complete.

---

## Troubleshooting

- **"Generate Audio (ElevenLabs)" button is disabled**: Open **Settings / API Key** and enter a valid ElevenLabs API key for the current browser session, or use **Upload Existing Audio** instead.
- **Uploaded audio fails to decode**: Ensure the file is a valid `.wav`, `.mp3`, or `.m4a` recording supported by your browser's Web Audio API decoder.
- **Gateway timeout or slow chat generation**: `/api/chat` streams NDJSON keep-alive heartbeats and automatically handles model failover; if a network interruption still occurs, simply re-send your prompt.
- **Importing a JSON fails validation**: Verify the file has top-level `campaign_name`, `organization`, `generated_at`, and a non-empty `test_cases` array matching the `socredintel_test_plan.json` schema.

---

## Local Setup & Commands

### Prerequisites
- Node.js 20+
- A valid `GEMINI_API_KEY` configured in your environment (see `.env.example`)

### Run Locally
```bash
npm install
npm run dev
```
The Express + Vite application starts on **http://localhost:3000**.

### Build & Type-Check
```bash
npm run lint    # Runs tsc --noEmit
npm run build   # Builds the production frontend bundle
npm start       # Serves the built app via server.ts
```
