# Come aggiungere un episodio

1. Carica il file audio (mp3 consigliato) nel bucket Cloudflare R2.
2. In `podcasts.json` imposta una volta sola `"storage"` con l'indirizzo pubblico del bucket
   (es. `https://pub-1234abcd.r2.dev`).
3. Aggiungi un blocco in `"episodes"`:

```json
{
  "id": "ep04",
  "title": "Titolo dell'episodio",
  "artist": "Nome artista (come in collezione)",
  "description": "Di cosa parla l'episodio.",
  "date": "2027-01-10",
  "duration": "32 min",
  "audio": "ep04.mp3",
  "image": "",
  "imagePrompt": "Descrizione per generare la copertina"
}
```

- `audio`: nome del file sul bucket, oppure un indirizzo completo `https://...`.
- `image`: lascialo vuoto per usare la copertina generata automaticamente. Quando avrai
  un'immagine (ad esempio creata con un generatore AI a partire da `imagePrompt`), mettila nella
  cartella `podcast/images/` e scrivi `"image": "images/ep04.jpg"`, oppure caricala sul bucket
  e scrivi solo il nome del file.
- Ricorda la virgola tra un episodio e l'altro.
