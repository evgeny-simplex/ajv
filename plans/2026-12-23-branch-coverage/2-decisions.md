# Decisions

## Priorities

- D1. Security fixes come first; 100% branch coverage is the second priority. 2026-12-23, conversation.
- D2 (R3). Each change is weighed by its value against its complexity; Ajv receives structural improvements, not patches. 2026-12-23, conversation.
- D3 (R2). An option is added only when it works in every case; tests cover all permutations of options. 2026-12-23, conversation.

## Compatibility

- D4 (R5). Ajv stays on major version 8; no change breaks existing users. 2026-12-23, conversation.

## Test suite

- D5 (R8). Upgrading the JSON-Schema-Test-Suite is part of the coverage work. 2026-12-23, conversation.
