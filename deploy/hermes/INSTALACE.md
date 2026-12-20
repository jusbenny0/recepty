# D3: instalace záloh a monitoringu na Hermesovi

Pro hlavní session, spouští se jako root na Hermesovi (`ssh hermes`). Nic z toho nemění aplikaci ani její DB.
Zdroj souborů je větev `produkce` na GitHubu. Pracovní strom aplikace (`master`) zůstává, jak je: soubory se berou
přes `git show`, nic se nemerguje.

Co vznikne:

| soubor | co dělá |
|---|---|
| `/usr/local/sbin/recepty-zaloha` | denní záloha: `pg_dump -Fc` + kontrola, fotky přes `rsync --link-dest`, rotace 7/4/6, úklid dumpů z `nasadit.sh` starších 30 dní |
| `/usr/local/sbin/recepty-test-obnovy` | týdenní obnova posledního dumpu do `recepty_test_obnovy`, porovnání počtů, 5 náhodných fotek, `dropdb` |
| `/usr/local/sbin/recepty-kontrola` | každých 5 min `GET 127.0.0.1:3010/api/health`, 2 chyby po sobě → upozornění |
| `/usr/local/sbin/recepty-upozorneni` | ntfy, pokud je nastavené, jinak jen záznam v journalu |
| `/etc/systemd/system/recepty-zaloha.{service,timer}` | 04:30 denně, `Persistent=true`, `OnFailure` → upozornění |
| `/etc/systemd/system/recepty-test-obnovy.{service,timer}` | neděle 05:15, `OnFailure` → upozornění |
| `/etc/systemd/system/recepty-kontrola.{service,timer}` | každých 5 min, stav v `/run/recepty-kontrola/` |
| `/etc/systemd/system/recepty-upozorneni@.service` | šablona pro `OnFailure` |
| `/etc/recepty-zaloha.env` | nastavení (root, 600); bez úprav platí výchozí hodnoty |

Zálohy: `/srv/backups/recepty/db/{denni,tydenni,mesicni}/recepty-RRRR-MM-DD.{dump,pocty}` a
`/srv/backups/recepty/fotky/{denni,tydenni,mesicni}/RRRR-MM-DD/`. Jen lokálně na Hermesovi (rozhodnutí O5, 20. 12.).
Staré soubory `db-*.sql.gz` a `uploads-*.tar.gz` ve stejné složce nový skript nemaže.

## 1. Soubory

```bash
APP=/srv/projects/claude/vlastni/recepty
cd "$APP" && git fetch -q origin produkce
REF=origin/produkce
git log --oneline -1 "$REF" || { echo "origin/produkce chybí, dál nepokračovat"; false; }   # má být commit z hlášení session
git show "$REF:deploy/hermes/recepty-zaloha.sh" | head -1 | grep -q '^#!/usr/bin/env bash' || echo "STOP: soubor v $REF chybí"

for f in zaloha test-obnovy kontrola upozorneni; do
  git show "$REF:deploy/hermes/recepty-$f.sh" > "/usr/local/sbin/recepty-$f"
  chown root:root "/usr/local/sbin/recepty-$f"; chmod 755 "/usr/local/sbin/recepty-$f"
done
for u in recepty-zaloha.service recepty-zaloha.timer recepty-test-obnovy.service recepty-test-obnovy.timer \
         recepty-kontrola.service recepty-kontrola.timer recepty-upozorneni@.service; do
  git show "$REF:deploy/hermes/systemd/$u" > "/etc/systemd/system/$u"
  chown root:root "/etc/systemd/system/$u"; chmod 644 "/etc/systemd/system/$u"
done
[ -e /etc/recepty-zaloha.env ] || { git show "$REF:deploy/hermes/recepty-zaloha.env.example" > /etc/recepty-zaloha.env; }
chown root:root /etc/recepty-zaloha.env; chmod 600 /etc/recepty-zaloha.env

systemctl daemon-reload
systemd-analyze verify /etc/systemd/system/recepty-{zaloha,test-obnovy,kontrola}.{service,timer} /etc/systemd/system/recepty-upozorneni@.service
```

`systemd-analyze verify` nemá nic vypsat (případně jen hlášky k cizím jednotkám).

## 2. První záloha ručně a kontrola

```bash
systemctl start recepty-zaloha.service; echo "exit $?"
journalctl -u recepty-zaloha -n 20 --no-pager -o cat
ls -la /srv/backups/recepty/db/denni /srv/backups/recepty/fotky/denni
cat /srv/backups/recepty/db/denni/recepty-$(date +%F).pocty
find /srv/backups/recepty/fotky/denni/$(date +%F) -type f | wc -l      # = find $APP/data/uploads -type f | wc -l
```

Čeká se: `exit 0`, v logu `DB: … tabulek s daty 11, recepty=164 uzivatele=2`, `Fotky: 344 souborů` (172 + 172 náhledů,
podle stavu 20. 12.), `Povýšeno do tydenni`, `Povýšeno do mesicni`, `Hotovo: záloha … v pořádku`.

## 3. Test obnovy ručně

```bash
systemctl start recepty-test-obnovy.service; echo "exit $?"
journalctl -u recepty-test-obnovy -n 20 --no-pager -o cat
sudo -u postgres psql -Atc "select count(*) from pg_database where datname='recepty_test_obnovy'"   # 0 = uklizeno
```

Čeká se: `recepty: obnoveno 164, při záloze 164, živá DB 164`, `fotky: ověřeno 5 náhodných, chybí 0`, `Hotovo`.

## 4. Vypnout starý cron (skript `/usr/local/sbin/recepty-backup.sh` zůstává)

Až po úspěšném kroku 2, ať se v 04:30 nesejdou oba.

```bash
crontab -l > /root/crontab-pred-d3-$(date +%F).txt
crontab -l | sed 's|^30 4 \* \* \* /usr/local/sbin/recepty-backup.sh$|# D3 (recepty-zaloha.timer): &|' | crontab -
crontab -l | grep recepty      # řádek má začínat „# D3“
```

## 5. Zapnout timery

```bash
systemctl enable --now recepty-zaloha.timer recepty-test-obnovy.timer recepty-kontrola.timer
systemctl list-timers 'recepty-*' --no-pager
```

Kontrola dostupnosti funguje i se starým buildem bez `/api/health` (ten vrací 401, kontrola pak bere `/login` 200).
Po 5–10 minutách:

```bash
journalctl -u recepty-kontrola -n 5 --no-pager -o cat    # v pořádku = žádný výpis (skript píše jen chyby a zotavení)
cat /run/recepty-kontrola/chyby-po-sobe                  # 0
```

Zkouška upozornění (bez ntfy jen řádek v journalu):

```bash
systemctl start 'recepty-upozorneni@recepty-zaloha.service.service'
journalctl -u 'recepty-upozorneni@*' -n 5 --no-pager -o cat
```

## 6. Volitelné: ntfy na telefon (čeká na Adama)

Adam si v aplikaci ntfy přihlásí téma s dlouhým náhodným názvem (třeba vygenerovaným `openssl rand -hex 12`;
na veřejném ntfy.sh je název tématu jediná ochrana). Hlavní pak doplní do `/etc/recepty-zaloha.env`:

```bash
NTFY_URL=https://ntfy.sh
NTFY_TOPIC=<téma>
# NTFY_TOKEN=<jen u vlastního ntfy serveru s přihlášením>
```

a vyzkouší: `/usr/local/sbin/recepty-upozorneni zprava "Receptář: zkouška" "Upozornění z Hermese funguje."`
Téma a token nepatří do vaultu ani do gitu.

## 7. `/api/health` na produkci

Endpoint je v kódu větve `produkce`. Na produkci se objeví až běžným nasazením (merge do `master` a `bash scripts/nasadit.sh`,
jen s Adamovým „ano“). Při tom prvním nasazení ještě běží stará verze `nasadit.sh` (bash čte původní soubor i po `git merge`),
takže kontrolu `/api/health` po startu dělá `nasadit.sh` až od dalšího nasazení (chování bashe ověřeno lokálně
na skriptu, který se sám přepíše `git merge --ff-only`; samotný nový blok kontrol v `nasadit.sh` prošel jen `bash -n`). Po nasazení ručně:

```bash
curl -s -w ' %{http_code}\n' http://127.0.0.1:3010/api/health   # {"ok":true,"db":true,"verze":"<sha>"} 200
curl -s -w ' %{http_code}\n' https://recepty.bmq.cz/api/health
```

## 8. Volitelné: UptimeRobot (Adam, vlastní účet)

Lokální kontrola nepozná výpadek Cloudflare Tunnelu ani internetu doma. Na to slouží externí hlídání:
UptimeRobot, monitor typu HTTP(s) na `https://recepty.bmq.cz/api/health`, interval 5 min (free tarif [neověřeno]),
upozornění e-mailem nebo do aplikace. Volitelně „Keyword“ monitor na `"ok":true`. Účet zakládá Adam sám.

## Návrat zpět

```bash
systemctl disable --now recepty-zaloha.timer recepty-test-obnovy.timer recepty-kontrola.timer
crontab /root/crontab-pred-d3-<datum>.txt          # vrátí řádek 30 4 * * * /usr/local/sbin/recepty-backup.sh
crontab -l | grep recepty
# volitelně jednotky a skripty pryč (zálohy v /srv/backups/recepty/{db,fotky} zůstávají):
rm -f /etc/systemd/system/recepty-{zaloha,test-obnovy,kontrola}.{service,timer} /etc/systemd/system/recepty-upozorneni@.service
rm -f /usr/local/sbin/recepty-{zaloha,test-obnovy,kontrola,upozorneni}
systemctl daemon-reload
```

`/api/health` se vrací běžným návratem buildu (`nasadit.sh` vrací jen build).

## Obnova ze zálohy (pro případ nouze, ne součást instalace)

```bash
D=/srv/backups/recepty/db/denni/recepty-<datum>.dump
systemctl stop recepty
sudo -u postgres pg_restore --clean --if-exists --no-owner -d recepty < "$D"   # přepíše živou DB! (soubor otevírá root, složky záloh jsou 700)
rsync -a --delete /srv/backups/recepty/fotky/denni/<datum>/ /srv/projects/claude/vlastni/recepty/data/uploads/
chown -R recepty /srv/projects/claude/vlastni/recepty/data/uploads
systemctl start recepty
```

Jen s Adamovým výslovným souhlasem; před tím udělat čerstvý dump (`systemctl start recepty-zaloha.service`).
