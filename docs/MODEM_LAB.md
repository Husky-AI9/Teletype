# Modem lab: noise and drift sweep

Run on 2026-11-07 in a Kiro chat, through the `tty-lab` MCP server's tools (`encode_tdd`, `add_noise`, `apply_drift`, `simulate_collision`, `decode_tdd`). Each number below comes from a tool result; none is estimated.

## Method

- **Message (100 characters):** `THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG 0123456789 CALL ME AT 5 PM, OK? SEE YOU SUNDAY, GRAN. GA`. It uses both shift sets and needs 107 Baudot codes.
- **Audio:** `encode_tdd` at 8000 Hz, 45.45 baud, 1400/1800 Hz FSK, 2.0 stop bits. 18,988 ms long. `mcp/tty-lab/out/encode_tdd-721ca87b42ce.wav`.
- **Noise:** `add_noise` with white Gaussian noise relative to the whole signal's RMS, seed `1100` for every step.
- **Drift:** `apply_drift`, a sender clock running fast (+) or slow (−): bit times and tone frequencies scale together.
- **Decode:** `decode_tdd` (one `Demodulator` and one decoder from `server/modem`).
- **CER:** Levenshtein edit distance between the sent and decoded text, divided by 100, computed with `mcp/tty-lab/src/cer.ts`.

## Results

| Step | CER | Framing errors | Notes |
|---|---|---|---|
| Clean | 0.00 | 0 | Mean confidence 0.995 |
| Noise 20 dB | 0.00 | 0 | Mean confidence 0.995 |
| Noise 10 dB | 0.00 | 0 | Mean confidence 0.993 (min 0.989) |
| Noise 5 dB | 0.00 | 0 | Mean confidence 0.989 (min 0.981) |
| Noise 0 dB | 0.00 | 0 | Mean confidence 0.975 (min 0.948) |
| Noise −5 dB | 1.00 | 0 | Carrier never detected: no events at all, empty text |
| Drift −3 % | 0.47 | 16 | Carrier dropped once at 460 ms; 72 codes instead of 107; text garbled from the start, e.g. `QUI--/0.0 OVER THE CNDG…` |
| Drift −2 % | 0.00 | 0 | Mean confidence 0.998 |
| Drift −1 % | 0.00 | 0 | Mean confidence 0.996 |
| Drift +1 % | 0.00 | 0 | Mean confidence 0.996 |
| Drift +2 % | 0.00 | 0 | Mean confidence 0.998 |
| Drift +3 % | 0.00 | 0 | Mean confidence 0.999 |
| Collision (see below) | 0.19 | 4 | Garbled while both signals overlap; clean before and after |

**Clipping note:** the modulator writes full-scale tones, so added noise pushes many samples past ±1, and the 16-bit WAV clips them. `add_noise` reported 14,987 clipped samples at 20 dB and 75,216 at −5 dB, out of about 152,000. The noise steps therefore measure noise plus clipping. Clipping hurts FSK little, because the information is in the tone frequency, not the amplitude, but it is part of what was measured.

## Collision

`simulate_collision` mixed a second message, `GRAN ARE YOU THERE Q GA` (4,379 ms), into the 100-character message 3,000 ms after it started, so both overlap from about 3.0 to 7.4 s. The mix was normalized to avoid clipping.

The decoder stayed locked on the first message's timing. It printed `THE QUICK BROWN` correctly, then 21 wrong characters during the overlap (`VKOC RUXIE MOECTHTT· C`, including one NUL code shown as `·`), and 4 framing errors between 7.0 and 7.6 s. It recovered at `G 0123456789` and printed the rest exactly. None of the second message's text appeared. During the overlap, character confidence fell to 0.64–0.93, against 0.995 everywhere else.

## What the sweep showed

The decoder copes well with noise down to 0 dB SNR with no errors, but has a cliff below that: at −5 dB the carrier detector never turns on, so it prints nothing rather than garbage. Drift is asymmetric. Any fast clock up to +3 % and a slow clock up to −2 % decode perfectly, but at −3 % (a slow sender: longer bits and lower tones) almost half the text is lost. That is the first limit to look at in the demodulator. A collision garbles only the overlap, and the drop in confidence there is a clear signal that turn-taking code could use to detect one.
