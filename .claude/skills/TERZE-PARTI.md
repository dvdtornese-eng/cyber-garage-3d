# Skill di terzi

Copiate senza modifiche, a commit fissato, con la loro licenza in ogni cartella.

| Skill                                            | Origine                                                                                                       | Commit    | Licenza    |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | --------- | ---------- |
| `cinematic-3d`                                   | [ShawnLYZ/cinematic-3d](https://github.com/ShawnLYZ/cinematic-3d)                                             | `47c04c1` | MIT        |
| `level-design`, `game-feel`, `camera-systems`    | [awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills)                | `07bce98` | Apache-2.0 |
| `threejs-qa-release`, `threejs-debug-profiler`   | [threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills)                                 | `def2d5b` | MIT        |

Le regole di `CLAUDE.md` vincono sempre. In particolare:

- `cinematic-3d`: solo la parte WebGL. Gli script per le foto non ci sono, perché installano pacchetti: si usa il nostro Playwright.
  Niente CDN. Le finiture (N8AO, alone) stanno già in `src/rendering/finish.ts`.
- `level-design`, `game-feel`, `camera-systems`: gli esempi sono per Godot, qui vale il metodo.
- `threejs-qa-release`, `threejs-debug-profiler`: niente installazioni; le prove stanno in `tests/e2e/`.
