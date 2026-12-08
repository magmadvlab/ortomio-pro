# Modelli di Interfaccia viva

Modelli originali creati per Orto Mio Pro con modellazione 3D assistita da Codex, senza mesh o texture di terzi. I sette file GLB sono distribuiti con [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). I colori sono memorizzati nei vertici e le geometrie sono compresse con Draco.

| File | Contenuto |
| --- | --- |
| `tomato-plant.glb` | Vaso in terracotta, fusto e germoglio, tutore, sei rami con foglie, tre fiori e tre pomodori con calici separati |
| `water-drop.glb` | Goccia e riflessi, riutilizzata per le precipitazioni |
| `sun.glb` | Disco solare e corona di dieci raggi |
| `cloud.glb` | Nuvola chiara a cinque lobi |
| `rain-cloud.glb` | Nuvola carica di pioggia |
| `snow-cloud.glb` | Nuvola e fiocco di neve a sei bracci |
| `moon.glb` | Superficie lunare con crateri in rilievo |

Il decoder WebAssembly e il relativo wrapper in `public/draco/` provengono da `three@0.187.0/examples/jsm/libs/draco/gltf/`. [Draco](https://github.com/google/draco) è distribuito da Google con [licenza Apache 2.0](../../draco/LICENSE). Il decoder viene caricato dallo stesso dominio dell’app.
