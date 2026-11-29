# Guida: Metti Online GRATIS 24/7 (senza carta di credito)

Questa guida ti permette di far girare **Tutti Gratis Ticino** 24 ore su 24 su un server cloud gratuito vicino alla Svizzera (**Render.com · Frankfurt**), così ricevi le notifiche istantanee sul telefono anche a PC spento.

---

## Passo 1 — Carica il progetto su GitHub (1 minuto)
1. Crea un account gratuito su [github.com](https://github.com) (se non ce l'hai già).
2. Crea un nuovo repository (anche **Privato**) chiamato `tutti-gratis-ticino` e carica dentro questa cartella *(oppure collega GitHub direttamente dalla chat e lo carico io per te!)*.

---

## Passo 2 — Deploy gratis in 2 clic su Render.com (2 minuti)
1. Vai su [render.com](https://render.com) e accedi con il tuo account **GitHub** (piano **Free**, nessuna carta di credito richiesta).
2. Clicca **New +** → **Blueprint** → seleziona il tuo repository `tutti-gratis-ticino`.
3. Render leggerà automaticamente il file `render.yaml` e ti chiederà solo:
   - **`NTFY_TOPIC`**: scrivi un nome segreto che scegli tu (es. `tutti-ticino-mario-9284`).
   - **`PANEL_PASSWORD`** *(consigliato)*: una password per proteggere il tuo pannello web.
   - **`TUTTI_CONFIG_JSON`**: lascialo pure vuoto all'inizio (parte già con il radar *"Tutto Gratis in Ticino"*!).
4. Clicca **Apply** e attendi ~2 minuti finché appare **Live** con il tuo indirizzo `https://tutti-gratis-ticino-xxxx.onrender.com`.

---

## Passo 3 — Tienilo sveglio 24/7 gratis (1 minuto)
Il piano gratuito di Render mette in pausa il server dopo 15 minuti senza visite. Per tenerlo **sempre sveglio 24/7**:
1. Vai su [cron-job.org](https://cron-job.org) (o [uptimerobot.com](https://uptimerobot.com)) — entrambi gratuiti.
2. Crea un nuovo monitor / cronjob:
   - **URL**: `https://TUO-LINK.onrender.com/health`
   - **Intervallo**: ogni **5 minuti**
3. Salva. Ora il tuo server resta attivo **24/7** e controlla `tutti.ch` ogni **20 secondi**!

---

## Passo 4 — Collega il telefono con `ntfy` (30 secondi)
1. Installa l'app gratuita **ntfy** (App Store iPhone o Google Play Android).
2. Apri l'app → tocca **+** → inserisci lo stesso identico `NTFY_TOPIC` del Passo 2.
3. Apri dal telefono il tuo pannello `https://TUO-LINK.onrender.com` → scheda **Notifiche ntfy.sh & Motore** → premi **Invia notifica di test**.

Fatto! Appena qualcuno pubblica qualcosa di gratuito in Ticino su `tutti.ch`, il telefono suonerà in pochi secondi.
