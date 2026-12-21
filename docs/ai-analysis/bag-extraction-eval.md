# Bag extraction eval

Generated 2026-12-21 05:10 UTC · 33 saved coffees with photos · models `gpt-6.1-sol`, `gpt-6.2-sol` · reasoning `low` · strict JSON schema.

Scored after the AddCoffeeForm backstop (aliases plus suffix-insensitive roaster match). *Exact spelling* means it returned the saved spelling character for character.

| Model | Pass | Roaster | Name | Exact spelling | False merges | Roast level | Country | Errors | Cost | Avg latency |
|---|---|---|---|---|---|---|---|---|---|---|
| `gpt-6.1-sol` | coffee in known list | 33/33 | 33/33 | 33/33 | – | 6/27 | 17/28 | 0 | $1.223 | 5.0s |
| `gpt-6.1-sol` | coffee removed | 32/33 | 29/33 | – | 0 | 6/27 | 17/28 | 0 | $1.220 | 4.0s |
| `gpt-6.2-sol` | coffee in known list | 33/33 | 33/33 | 33/33 | – | 6/27 | 17/28 | 0 | $1.223 | 3.3s |
| `gpt-6.2-sol` | coffee removed | 31/33 | 29/33 | – | 0 | 6/27 | 17/28 | 0 | $1.220 | 3.0s |

## Misses (review by hand when models are close)

- `gpt-6.1-sol` (without) saved **Desnudo — Colombia**, got **Desnudo Coffee — Colombia Microlot #86**
- `gpt-6.1-sol` (without) saved **Kirkland — Colombian Supremo**, got **Kirkland Signature — Colombian Supremo**
- `gpt-6.2-sol` (without) saved **Kirkland — Colombian Supremo**, got **Kirkland Signature — Colombian Supremo**
- `gpt-6.1-sol` (without) saved **Cuvée Coffee — Emporium Medium House Blend**, got **CUVÉE COFFEE — EMPORIUM**
- `gpt-6.2-sol` (without) saved **Cuvée Coffee — Emporium Medium House Blend**, got **Cuvée Coffee — Emporium**
- `gpt-6.1-sol` (without) saved **Cambraia — Brazil Minas Mountains**, got **CAMBRAIA — Brazil Minas Mountains Blend Espresso Roast**
- `gpt-6.2-sol` (without) saved **Cambraia — Brazil Minas Mountains**, got **Cambraia — Brazil Minas Mountains Blend Espresso Roast**
- `gpt-6.2-sol` (without) saved **Kumquat Coffee Co — Kindred**, got **Loquat — Kindred**
