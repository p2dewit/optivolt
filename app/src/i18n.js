const LANGUAGE_STORAGE_KEY = "optivolt-language";
const SUPPORTED_LANGUAGES = new Set(["en", "nl"]);

const NL = {
  "Optimizer": "Optimalisatie",
  "Predictions": "Voorspellingen",
  "Settings": "Instellingen",
  "STRATEGY": "STRATEGIE",
  "STATE OF CHARGE": "LAADSTATUS",
  "Home battery state of charge": "Laadstatus thuisaccu",
  "Electric vehicle battery state of charge": "Laadstatus accu elektrische auto",
  "Open battery state of charge chart": "Grafiek acculaadstatus openen",
  "Open EV state of charge chart": "Grafiek auto-SoC openen",
  "Trade": "Handel",
  "Targets strong forecast returns": "Streeft naar het hoogste verwachte rendement",
  "through smart imports, exports,": "door slim in te kopen en te verkopen,",
  "and battery use.": "met optimaal batterijgebruik.",
  "Green": "Groen",
  "Prioritizes solar and battery": "Geeft voorrang aan zonne-energie en",
  "self-consumption; charging and": "eigen verbruik uit de accu; laden en",
  "exports must pay off.": "terugleveren moeten lonen.",
  "Winter mode": "Wintermodus",
  "Charges in the cheapest slots to": "Laadt op de goedkoopste momenten om",
  "cover later demand while reducing": "latere vraag te dekken en tegelijk",
  "grid-import costs, without export.": "netkosten te beperken zonder export.",
  "Self-Sufficiency": "Nul op de meter",
  "Minimizes grid imports by using": "Beperkt netafname door zonne-energie",
  "solar and stored battery energy": "en opgeslagen accustroom te gebruiken",
  "for household and EV demand.": "voor huis en elektrische auto.",
  "Confirm strategy change": "Strategiewijziging bevestigen",
  "Trade seeks the best financial result across the configured forecast horizon. It compares all-in import and export prices, battery wear, losses, and configured costs. The model may charge from the grid or discharge the battery when this improves the forecast result. It can also export battery energy when the expected revenue justifies the wear and replacement cost. Solar and battery flows are scheduled subject to SoC, power, and device limits.": "Handel streeft naar het beste financiële resultaat over de ingestelde voorspellingsperiode. De strategie vergelijkt totale import- en exportprijzen, accuslijtage, omzettingsverliezen en ingestelde kosten. De accu kan vanaf het net worden geladen of worden ontladen als dat het verwachte resultaat verbetert. Accustroom kan ook worden teruggeleverd als de verwachte opbrengst opweegt tegen slijtage en de kosten van later vervangen. Zonne-energie en accustromen worden gepland binnen de SoC-, vermogens- en apparaatlimieten.",
  "Green follows horizon-wide cost optimization with solar used for household demand first. It charges or uses stored energy when doing so lowers forecast costs. Battery export is allowed only when revenue clears the cheapest later replacement cost. Surplus solar may be exported only when that beats storing it for later. Both export decisions include battery losses, battery wear, and the configured profit margin. Otherwise, solar surplus is curtailed.": "Groen optimaliseert de kosten over de hele ingestelde periode en gebruikt zonne-energie eerst voor het huis. De accu wordt geladen of ontladen als dat de verwachte kosten verlaagt. Accu-export is alleen toegestaan als de opbrengst hoger is dan de goedkoopste latere vervangingskosten. Overtollige zonne-energie mag alleen worden teruggeleverd als dat meer oplevert dan opslaan voor later. Beide exportkeuzes houden rekening met omzettingsverlies, accuslijtage en de ingestelde winstmarge. Anders wordt overtollige zonne-energie begrensd.",
  "Winter mode minimizes total grid-import cost across the configured horizon. It uses forecast load and prices to choose the lowest-cost charge slots that can cover later demand. Battery power limits, SoC limits, charging efficiency, and battery wear are included. Battery export and PV export are disabled. Surplus PV is curtailed if it cannot be stored.": "Wintermodus beperkt de totale netimportkosten over de ingestelde periode. De strategie gebruikt de voorspelde belasting en prijzen om de goedkoopste laadmomenten te kiezen die in de latere vraag kunnen voorzien. Daarbij houdt zij rekening met vermogenslimieten, SoC-limieten, laadrendement en accuslijtage. Export vanuit de accu en zonne-energie is uitgeschakeld. Overtollige zonne-energie wordt begrensd als deze niet kan worden opgeslagen.",
  "Self-Sufficiency minimizes forecast grid imports across the configured horizon regardless of price. It gives solar and stored battery energy priority for household and EV demand and respects minimum and maximum SoC and device power limits. It does not discharge the battery to export. Any surplus PV can still be exported if it cannot be used or stored.": "Nul op de meter beperkt de voorspelde netimport over de ingestelde periode, ongeacht de prijs. Zonne-energie en opgeslagen accustroom krijgen voorrang voor het huis en de elektrische auto. De minimale en maximale SoC en de vermogenslimieten van apparaten blijven gelden. De accu wordt niet ontladen om stroom terug te leveren. Overtollige zonne-energie kan wel worden teruggeleverd als deze niet kan worden gebruikt of opgeslagen.",
  "DAY ACTUALS": "DAGACTUALS",
  "Revenue": "Opbrengst",
  "← Yesterday": "← Gisteren",
  "← Today": "← Vandaag",
  "← Previous day": "← Vorige dag",
  "Today": "Vandaag",
  "Yesterday": "Gisteren",
  "Tomorrow": "Morgen",
  "Tomorrow →": "Morgen →",
  "Next day →": "Volgende dag →",
  "Loading today’s GX actuals…": "Werkelijke GX-gegevens van vandaag laden…",
  "GRID IMPORT": "NETIMPORT",
  "GRID EXPORT": "NETEXPORT",
  "Actual": "Werkelijk",
  "Planned": "Gepland",
  "REVENUE": "OPBRENGST",
  "IMPORT COST": "IMPORT-KOSTEN",
  "EXPORT REVENUE": "EXPORT-OPBRENGST",
  "BATTERY WEAR COST": "BATTERIJ-SLIJTAGE-KOSTEN",
  "OPTIMIZED PLAN": "GEOPTIMALISEERD PLAN",
  "DAILY GRID ENERGY · ↓ IMPORT · ↑ EXPORT (kWh)": "DAGENERGIE NET · ↓ INKOOP · ↑ TERUGLEVERING (kWh)",
  "Terminal": "Eind-​SoC",
  "Terminal SoC": "Eind-​SoC",
  "zero": "nul",
  "min": "min",
  "avg": "gem",
  "max": "max",
  "custom": "aangepast",
  "Custom": "Aangepast",
  "Custom price": "Aangepaste prijs",
  "e.g. 17.4": "bijv. 17,4",
  "Schedule battery rebalancing": "Accu-herbalancering plannen",
  "Battery has not reached 100% recently. Consider scheduling battery rebalancing.": "De accu heeft onlangs geen 100% bereikt. Overweeg een accu-herbalancering te plannen.",
  "Update data before recompute": "Gegevens bijwerken vóór herberekening",
  "Push schedule to Victron": "Schema naar Victron sturen",
  "Correct plan": "Geldig plan",
  "Live block guard": "Live blokbewaking",
  "Off": "Uit",
  "Monitor only": "Alleen bewaken",
  "Automatic adjustment": "Automatisch aanpassen",
  "Status unavailable": "Status niet beschikbaar",
  "Keeps consecutive charging or discharging slots together, including lower-power slots near full or empty SoC. Hover over or focus the status to see the recognized block. The guard adjusts SoC targets, not battery power limits, and checks every minute. Monitor only shows proposals; automatic changes require “Push schedule to Victron” to be on.": "Houdt opeenvolgende laad- en ontlaadblokken bij elkaar, ook bij lager vermogen vlak voor een volle of lege accu. Beweeg over de status of geef deze focus om het herkende blok te bekijken. De bewaking past SoC-doelen aan, niet de vermogenslimieten, en controleert elke minuut. In de bewakingsmodus worden alleen voorstellen getoond. Automatische aanpassingen vereisen dat ‘Schema naar Victron sturen’ is ingeschakeld.",
  "Recompute": "Herberekenen",
  "Status": "Status",
  "Initializing…": "Initialiseren…",
  "Battery calibration": "Accukalibratie",
  "Automatic calibration scheduled for": "Automatische accukalibratie gepland voor",
  "Searching for the lowest-cost full-charge window": "Zoeken naar het goedkoopste laadvenster voor een volle accu",
  "Searching for the lowest-cost charge": "Zoeken naar het goedkoopste laadmoment",
  "Automatic calibration is active": "Automatische accukalibratie is actief",
  "the battery has reached 100% and is in its configured hold period.": "de accu heeft 100% bereikt en wordt volgens instelling op 100% gehouden.",
  "Searching the plan for the lowest-cost 100% charge": "Zoeken naar het goedkoopste planmoment om de accu tot 100% te laden",
  "Automatic calibration is enabled. The next search starts": "Automatische accukalibratie is ingeschakeld. De volgende zoektocht begint",
  "Automatic calibration is due and will start after the current manual battery hold.": "Automatische accukalibratie is aan de beurt en start zodra de huidige handmatige accuvasthouding is afgelopen.",
  "Automatic calibration is enabled and will schedule the first full charge from the current forecast.": "Automatische accukalibratie is ingeschakeld en plant de eerste volledige lading op basis van de huidige voorspelling.",
  "Search starts": "Zoeken start",
  "Active: battery is at 100% and in its configured hold period.": "Actief: de accu is 100% en wordt volgens instelling op 100% gehouden.",
  "Due; waiting for the current manual battery hold to finish.": "Aan de beurt; wacht tot de huidige handmatige accuvasthouding is afgelopen.",
  "Enabled; first full charge will be scheduled from the current forecast.": "Ingeschakeld; de eerste volledige lading wordt gepland op basis van de huidige voorspelling.",
  " (complete by": " (voltooi vóór",
  "; complete by": "; voltooi vóór",
  "; target completion": "; voltooiing uiterlijk",
  "Now": "Nu",
  "SoC": "SoC",
  "Plan start": "Start plan",
  "Plan end": "Einde plan",
  "Predicted load": "Voorspelde belasting",
  "Predicted PV": "Voorspelde zonne-energie",
  "Avg. import price": "Gem. importprijs",
  "Load split": "Verdeling belasting",
  "grid · battery · PV": "net · accu · zon",
  "EV split": "Verdeling auto",
  "Total:": "Totaal:",
  "Tipping points": "Omslagpunten",
  "charge · use · export": "laden · verbruik · export",
  "Battery SoC": "Accu-SoC",
  "Energy prices": "Energieprijzen",
  "DA reliability · 30d": "DA-betrouwbaarheid · 30 d",
  "Worst day error: —": "Max. error: —",
  "No recent measurements from any load predictor are available.": "Er zijn geen recente meetgegevens van de belastingvoorspellers beschikbaar.",
  "Accuracy coverage": "Datadekking nauwkeurigheid",
  "predictor sources available": "voorspellerbronnen beschikbaar",
  "have no recent measurements": "hebben geen recente metingen",
  "2DA reliability · 30d": "2DA-betrouwbaarheid · 30 d",
  "Predicted load and solar": "Voorspelde belasting en zonne-energie",
  "Schedule table": "Schemaoverzicht",
  "Show DESS details": "DESS-details tonen",
  "Show kWh": "kWh tonen",
  "Load Forecast": "Belastingvoorspelling",
  "The load forecast is the sum of all predictors below.": "De belastingvoorspelling is de som van alle voorspellers hieronder.",
  "Sensor": "Sensor",
  "Lookback (weeks)": "Terugkijkperiode (weken)",
  "A profile per weekday": "Een profiel per weekdag",
  "Weekdays / weekend": "Weekdagen / weekend",
  "Weekdays / Sat / Sun": "Weekdagen / za / zo",
  "All days together": "Alle dagen samen",
  "Which past days are averaged into the profile a forecast day uses.": "Bepaalt welke dagen uit de historie worden gemiddeld voor een voorspellingsdag.",
  "Historical": "Historisch",
  "Temperature": "Temperatuur",
  "historical": "historisch",
  "temperature": "temperatuur",
  "Fixed": "Vast",
  "Fixed Load (W)": "Vast verbruik (W)",
  "Temperature Bins": "Temperatuurklassen",
  "Aggregation": "Samenvoeging",
  "Mean": "Gemiddelde",
  "Median": "Mediaan",
  "per weekday": "per weekdag",
  "week/weekend": "week/weekend",
  "week/Sat/Sun": "week/za/zo",
  "all days pooled": "alle dagen samen",
  "no sensor": "geen sensor",
  "bins": "klassen",
  "mean": "gemiddelde",
  "median": "mediaan",
  "+ Add Predictor": "+ Voorspeller toevoegen",
  "Forecast Load": "Belasting voorspellen",
  "Min Load": "Min. belasting",
  "Peak Load": "Piekbelasting",
  "Total Load": "Totale belasting",
  "Avg Error": "Gem. fout",
  "PV Forecast": "Zonne-energie voorspellen",
  "PV Sensor": "Zonnesensor",
  "Select a sensor…": "Selecteer een sensor…",
  "Latitude": "Breedtegraad",
  "Longitude": "Lengtegraad",
  "History (days)": "Historie (dagen)",
  "Mode": "Modus",
  "Hourly": "Per uur",
  "Hybrid": "Hybride",
  "15-min": "15 min",
  "Model": "Model",
  "Clear-sky ratio": "Verhouding met heldere hemel",
  "Robust linear": "Robuust lineair",
  "Forecast PV": "Zonne-energie voorspellen",
  "Total PV": "Totale zonne-energie",
  "Peak": "Piek",
  "Compare Strategies": "Strategieën vergelijken",
  "Run full validation on all combinations for the last 7 days.": "Voer een volledige validatie uit van alle combinaties over de afgelopen 7 dagen.",
  "Run Comparison": "Vergelijking uitvoeren",
  "Forecast": "Voorspelling",
  "Manual adjustment": "Handmatige aanpassing",
  "Load": "Belasting",
  "PV": "Zon",
  "Set to": "Instellen op",
  "Add": "Toevoegen",
  "Watts": "Watt",
  "Start": "Start",
  "End": "Einde",
  "Delete": "Verwijderen",
  "Save": "Opslaan",
  "Manual adjustments": "Handmatige aanpassingen",
  "Load Prediction Accuracy": "Nauwkeurigheid belastingvoorspelling",
  "PV Prediction Accuracy": "Nauwkeurigheid zonne-energievoorspelling",
  "Detailed Accuracy": "Gedetailleerde nauwkeurigheid",
  "Strategy Comparison": "Strategieën vergelijken",
  "Type": "Type",
  "Lookback": "Terugkijkperiode",
  "Day grouping": "Dagindeling",
  "Params": "Parameters",
  "MAE": "MAE",
  "RMSE": "RMSE",
  "MAPE": "MAPE",
  "Actions": "Acties",
  "System settings": "Systeeminstellingen",
  "Fetch settings": "Instellingen ophalen",
  "Battery capacity (Wh)": "Accucapaciteit (Wh)",
  "Battery cost (c€/kWh)": "Accukosten (c€/kWh)",
  "Min SoC (%)": "Min. SoC (%)",
  "Max SoC (%)": "Max. SoC (%)",
  "Max charge (W)": "Max. laadvermogen (W)",
  "Max discharge (W)": "Max. ontlaadvermogen (W)",
  "Max grid import (W)": "Max. netimport (W)",
  "Max grid export (W)": "Max. netexport (W)",
  "Gridmeter corrections": "Correcties netmeter",
  "Correction import": "Importcorrectie",
  "Correction export": "Exportcorrectie",
  "Multipliers for measured grid power in Day Actuals. A value of 1.0000 leaves the measurement unchanged.": "Vermenigvuldigers voor het gemeten netvermogen in Dagactuals. Met 1,0000 blijft de meting ongewijzigd.",
  "Charge efficiency (%)": "Laadrendement (%)",
  "Discharge efficiency (%)": "Ontlaadrendement (%)",
  "Step (min)": "Stap (min)",
  "Idle drain (W)": "Rustverbruik (W)",
  "Rebalance hold (h)": "Vasthouden na herbalancering (uur)",
  "Automatic monthly full-charge calibration": "Maandelijkse automatische kalibratie bij volle accu",
  "Starts searching 25 days after the last full charge and schedules the lowest-cost 100% charge and hold by day 28. Uses the configured rebalance hold time.": "Zoekt vanaf 25 dagen na de laatste volledige lading en plant uiterlijk op dag 28 het goedkoopste moment om tot 100% te laden en vast te houden. Gebruikt de ingestelde vasthoudtijd voor herbalancering.",
  "Block feed-in when export price is negative": "Teruglevering blokkeren bij een negatieve exportprijs",
  "Data Sources": "Databronnen",
  "Prices": "Prijzen",
  "Victron VRM": "Victron VRM",
  "API": "API",
  "Load prediction": "Belastingvoorspelling",
  "PV prediction": "Zonne-energievoorspelling",
  "Current SoC": "Huidige SoC",
  "Victron MQTT": "Victron MQTT",
  "Extra horizon (days)": "Extra horizon (dagen)",
  "Price forecast URL": "URL prijsvoorspelling",
  "PRICES": "PRIJZEN",
  "VAT (%)": "Btw (%)",
  "Energy tax (excl. VAT)": "Energiebelasting (excl. btw)",
  "Buy cost/kWh (excl. VAT)": "Inkoopkosten/kWh (excl. btw)",
  "Sell cost/kWh (excl. VAT)": "Verkoopkosten/kWh (excl. btw)",
  "EpexPredictor IP address": "IP-adres EpexPredictor",
  "Used by the scheduled EPEX fetcher to request prices from EpexPredictor on port 8000. Leave empty only if EPEX_PREDICTOR_URL is configured separately.": "Wordt door de geplande EPEX-ophaler gebruikt om prijzen op te vragen bij EpexPredictor via poort 8000. Laat dit alleen leeg als EPEX_PREDICTOR_URL apart is ingesteld.",
  "Net metering (Saldering)": "Salderen",
  "Show prices incl VAT": "Prijzen incl. btw tonen",
  "Daily Grid Charges": "Dagelijkse netbeheerkosten",
  "Include Grid Charges": "Netbeheerkosten meerekenen",
  "Enter the daily amount including VAT. When enabled, DAY ACTUALS adds this fixed daily cost. The VAT display setting also converts it to the selected VAT view.": "Vul het dagbedrag inclusief btw in. Als dit is ingeschakeld, telt Dagactuals deze vaste dagkosten mee. De btw-instelling past het bedrag aan de gekozen btw-weergave aan.",
  "Include energy tax in day totals": "Energiebelasting meetellen in dagtotalen",
  "Strategy": "Strategie",
  "Trade optimizes projected financial return using the all-in buy and sell prices, battery wear, and configured energy costs. It may charge or export battery energy when the forecast economics support it.": "Handel optimaliseert het verwachte financiële resultaat op basis van totale inkoop- en verkoopprijzen, accuslijtage en ingestelde energiekosten. De accu kan worden geladen of stroom terugleveren als de voorspelde opbrengst dit ondersteunt.",
  "GREEN SETTINGS": "GROENE INSTELLINGEN",
  "Green export profit margin (%)": "Winstmarge groene export (%)",
  "Green follows Winter's horizon-wide cost optimization with PV serving household load first. It charges or uses stored energy only when that reduces forecast costs. Battery export must beat its cheapest later replacement cost; surplus PV export must beat the value of storing it for later use. Both include battery losses, wear, and this margin. Unprofitable surplus PV is curtailed.": "Groen optimaliseert de kosten over de hele horizon en gebruikt zonne-energie eerst voor het huis. Laden en opgeslagen energie gebruiken verlaagt alleen de voorspelde kosten. Accu-export moet meer opleveren dan later goedkoop vervangen. Overtollige zonne-energie exporteren moet meer opleveren dan bewaren voor later. Beide houden rekening met omzettingsverlies, accuslijtage en deze marge. Niet-rendabele zonne-energie wordt begrensd.",
  "WINTER MODE": "WINTERMODUS",
  "Winter mode uses the configured price and load forecast horizon to minimize total grid-import cost. It charges the battery in the most cost-effective slots to cover later demand, accounting for battery efficiency and wear. It never exports to the grid; surplus PV is curtailed when the battery cannot store it.": "Wintermodus gebruikt de ingestelde prijs- en belastingvoorspelling om de totale netimportkosten te beperken. De accu wordt op de voordeligste momenten geladen om latere vraag te dekken, met inachtneming van rendement en accuslijtage. Er wordt nooit teruggeleverd. Overtollige zonne-energie wordt begrensd als de accu deze niet kan opslaan.",
  "SELF-SUFFICIENCY": "NUL OP DE METER",
  "Self-Sufficiency minimizes forecast grid imports across the configured horizon. It prioritizes solar and stored battery energy for household and EV demand, respects the configured minimum SoC, and does not discharge the battery to export. The forecast horizon still applies.": "Nul op de meter beperkt de voorspelde netimport over de ingestelde horizon. Zonne-energie en opgeslagen accustroom gaan eerst naar het huis en de elektrische auto. De ingestelde minimale SoC blijft gelden en de accu wordt niet ontladen om terug te leveren.",
  "Home Assistant": "Home Assistant",
  "WebSocket URL": "WebSocket-URL",
  "Access Token": "Toegangstoken",
  "EV Charging": "EV-laden",
  "Min charge current (A)": "Min. laadstroom (A)",
  "Max charge current (A)": "Max. laadstroom (A)",
  "Current is per phase; OptiVolt models both e-Golf charging phases (2 × 230 V).": "De stroom is per fase. OptiVolt modelleert beide laadfasen van de e-Golf (2 × 230 V).",
  "Minimum charging block": "Minimaal laadblok",
  "30 minutes": "30 minuten",
  "60 minutes": "60 minuten",
  "Keeps each charging session together; a shorter final session is allowed when it reaches a scheduled target.": "Houdt elke laadsessie aaneengesloten. Een kortere laatste sessie mag als daarmee een gepland doel wordt bereikt.",
  "EV battery capacity (kWh)": "Accucapaciteit auto (kWh)",
  "Charging efficiency (%)": "Laadrendement (%)",
  "Max charge level (%)": "Maximaal laadniveau (%)",
  "Ceiling for opportunistic charging; targets and trips still charge above it. 100 = no cap.": "Maximum voor opportunistisch laden. Geplande doelen en ritten kunnen dit overschrijden. 100 = geen limiet.",
  "Trip SoC buffer (%)": "SoC-buffer voor ritten (%)",
  "Extra charge required at departure on top of a trip's estimated usage.": "Extra lading bij vertrek boven op het geschatte verbruik van de rit.",
  "SoC sensor entity ID": "Entiteit-ID SoC-sensor",
  "Current EV SoC (%)": "Huidige SoC auto (%)",
  "Current app range (km)": "Actuele actieradius in app (km)",
  "Apply correction": "Correctie toepassen",
  "Enter the current SoC and (optionally) the range shown by the vehicle app. The range is calibrated against the two outside temperatures below.": "Vul de huidige SoC in en eventueel de actieradius uit de auto-app. De actieradius wordt afgestemd op de twee buitentemperaturen hieronder.",
  "Plug sensor entity ID": "Entiteit-ID laadkabelsensor",
  "Car Locked entity ID": "Entiteit-ID auto vergrendeld",
  "Charge button entity ID": "Entiteit-ID laadknop",
  "OptiVolt sends one short ON pulse to this momentary button to start or stop charging. It never uses the button’s reset state as the charging status.": "OptiVolt stuurt één korte AAN-puls naar deze drukknop om laden te starten of stoppen. De ruststand van de knop wordt nooit als laadstatus gebruikt.",
  "Victron AC-OUT power L1 entity ID": "Entiteit-ID Victron AC-OUT-vermogen L1",
  "Victron AC-OUT power L2 entity ID": "Entiteit-ID Victron AC-OUT-vermogen L2",
  "Grid outage EV charging": "EV-laden bij netstoring",
  "Stop EV charging": "EV-laden stoppen",
  "Keep EV charging on": "EV-laden aanhouden",
  "Stop mode blocks planned and manual charging when the configured Victron Grid lost alarm reports an alarm. The alarm must remain active for one minute; normal charging resumes after the sensor reports no alarm for one minute. Unknown or unavailable sensor readings do not count as a grid outage.": "In de stopstand worden gepland en handmatig laden geblokkeerd wanneer het ingestelde Victron-alarm voor netuitval actief is. Het alarm moet één minuut actief blijven. Normaal laden hervat nadat de sensor één minuut geen alarm meldt. Onbekende of niet-beschikbare meetwaarden gelden niet als netstoring.",
  "Grid lost alarm sensor entity ID": "Entiteit-ID alarm netuitval",
  "EV charging power increase threshold (W)": "Drempel toename EV-laadvermogen (W)",
  "Both AC-OUT phases must rise together by this combined amount to confirm charging. A drop to 65% of this threshold confirms charging stopped.": "Beide AC-OUT-fasen moeten samen met dit vermogen stijgen om laden te bevestigen. Een daling tot 65% van deze drempel bevestigt dat laden is gestopt.",
  "Minimum phase increase (% of threshold)": "Minimale toename per fase (% van drempel)",
  "Each phase must also rise by at least this percentage of the combined threshold (minimum 100 W). Used to confirm both charging start and stop. Default: 20%.": "Elke fase moet ook minstens dit percentage van de totale drempel stijgen (minimaal 100 W). Dit bevestigt starten en stoppen. Standaard: 20%.",
  "Actual EV charging current (A)": "Werkelijke laadstroom auto (A)",
  "Used to estimate the car’s rising SoC between delayed Volkswagen updates. Default: 10 A.": "Wordt gebruikt om de stijgende SoC te schatten tussen vertraagde updates van Volkswagen. Standaard: 10 A.",
  "Volkswagen charging status entity ID (optional)": "Entiteit-ID laadstatus Volkswagen (optioneel)",
  "Used only to measure Volkswagen update delay after Victron confirms a power change.": "Wordt alleen gebruikt om de updatevertraging van Volkswagen te meten nadat Victron een vermogenswijziging bevestigt.",
  "Climate control switch entity ID": "Entiteit-ID schakelaar klimaatregeling",
  "OptiVolt toggles this Home Assistant switch to preheat the car for recurring weekly targets.": "OptiVolt bedient deze Home Assistant-schakelaar om de auto voor terugkerende weekdoelen voor te verwarmen.",
  "Preheat lead time (minutes)": "Voorverwarmtijd (minuten)",
  "Climate control starts this long before a recurring target time.": "De klimaatregeling start zoveel tijd vóór een terugkerend doel.",
  "Outside temperature entity ID": "Entiteit-ID buitentemperatuursensor",
  "Range temperature sensor 1": "Temperatuursensor actieradius 1",
  "Range temperature sensor 2": "Temperatuursensor actieradius 2",
  "OptiVolt averages these two non-VW outside sensors when saving a manual range reference.": "OptiVolt neemt het gemiddelde van deze twee buitensensoren, buiten Volkswagen om, bij het opslaan van een handmatige actieradiusreferentie.",
  "Window heating entity ID": "Entiteit-ID achterruitverwarming",
  "Range entity ID": "Entiteit-ID actieradius",
  "Charging power sensor entity ID": "Entiteit-ID laadvermogenssensor",
  "EV GX power sensor entity ID": "Entiteit-ID GX-vermogenssensor auto",
  "GX submeter used to show actual EV energy flows in DAY ACTUALS.": "GX-submeter voor de werkelijke energiestromen van de auto in Dagactuals.",
  "Total charged sensor entity ID": "Entiteit-ID sensor totaal geladen",
  "Last charge sensor entity ID": "Entiteit-ID sensor laatste laadsessie",
  "Range gauge maximum (km)": "Maximum actieradiusmeter (km)",
  "The Range bar is full at this estimated driving range.": "De actieradiusbalk is volledig gevuld bij deze geschatte afstand.",
  "EV picture": "Afbeelding auto",
  "Enter an image URL or a filename from app/ev-images. WebP is preferred; a matching transparent PNG is tried if a WebP cannot load.": "Vul een afbeeldings-URL of bestandsnaam uit app/ev-images in. WebP heeft de voorkeur. Als WebP niet laadt, wordt een bijbehorende transparante PNG geprobeerd.",
  "SOLVER": "OPLOSSER",
  "Enable multi-threading": "Multithreading inschakelen",
  "Maximum threads": "Maximum aantal threads",
  "Maximum CPU threads for native HiGHS when multi-threading is enabled. When disabled, it uses one thread; the WASM fallback is single-threaded.": "Maximum aantal processorthreads voor native HiGHS wanneer multithreading is ingeschakeld. Anders wordt één thread gebruikt. De WASM-terugvalversie gebruikt één thread.",
  "Solver time limit (seconds)": "Tijdslimiet solver (seconden)",
  "Maximum time allowed for each optimizer solve. Default: 30 seconds.": "Maximale rekentijd per optimalisatie. Standaard: 30 seconden.",
  "MIP-gap values are saved separately for Trade, Green, Winter mode, and Self-Sufficiency. Normal plan calculations use the active strategy's value; Find optimum uses the selected strategy's value.": "MIP-gapwaarden worden apart opgeslagen voor Handel, Groen, Wintermodus en Nul op de meter. Normale planberekeningen gebruiken de waarde van de actieve strategie. ‘Optimum zoeken’ gebruikt de geselecteerde strategie.",
  "Find optimum strategy": "Strategie voor optimum zoeken",
  "Selects the strategy to benchmark and the MIP-gap value shown beside it.": "Selecteert de strategie voor de benchmark en de getoonde MIP-gapwaarde.",
  "MIP gap (%)": "MIP-gap (%)",
  "Lower values seek a closer-to-optimal solution but can take longer. Default: 2.00%.": "Een lagere waarde zoekt een betere oplossing, maar kan langer duren. Standaard: 2,00%.",
  "Find optimum": "Optimum zoeken",
  "Sensors": "Sensoren",
  "Home Assistant sensors fetched for predictions. Sensors sharing a display name are summed.": "Home Assistant-sensoren voor voorspellingen. Sensoren met dezelfde weergavenaam worden opgeteld.",
  "+ Add Sensor": "+ Sensor toevoegen",
  "Derived sensors add and subtract the sensors above; each may also use derived sensors defined before it.": "Afgeleide sensoren tellen bovenstaande sensoren op en trekken ze van elkaar af. Ze kunnen ook eerder gedefinieerde afgeleide sensoren gebruiken.",
  "+ Add Derived Sensor": "+ Afgeleide sensor toevoegen",
  "Enable EV charging": "EV-laden inschakelen",
  "Schedule": "Schema",
  "+ Add entry": "+ Item toevoegen",
  "Weekly ready-by targets": "Wekelijkse laad- en vertrekmomenten",
  "+ Add weekly target": "+ Weekdoel toevoegen",
  "Mon": "Ma",
  "Tue": "Di",
  "Wed": "Wo",
  "Thu": "Do",
  "Fri": "Vr",
  "Sat": "Za",
  "Sun": "Zo",
  "Ready by": "Gereed om",
  "Target SoC (%)": "Doel-SoC (%)",
  "Preheat using climate control": "Voorverwarmen met klimaatregeling",
  "The optimizer meets this target at the lowest available charging cost. Preheating starts the configured climate entity before the ready-by time and stops it at that time; the cable must be connected and locked.": "De optimizer bereikt dit doel tegen de laagst mogelijke laadkosten. De ingestelde klimaatregeling start vóór de gewenste tijd en stopt op dat moment. De laadkabel moet aangesloten en vergrendeld zijn.",
  "Cancel": "Annuleren",
  "Trip": "Rit",
  "Arrival": "Aankomst",
  "Departure": "Vertrek",
  "Target": "Doel",
  "Time": "Tijd",
  "SoC value": "SoC-waarde",
  "0%": "0%",
  "100%": "100%",
  "Range": "Actieradius",
  "Charging power": "Laadvermogen",
  "Last charge": "Laatste laadsessie",
  "Total charged": "Totaal geladen",
  "Charging cable": "Laadkabel",
  "Outside temperature": "Buitentemperatuur",
  "Charging": "Laden",
  "Charger": "Laadpaal",
  "Preheat": "Voorverwarmen",
  "No EV charging in current plan": "Geen EV-laden in het huidige plan",
  "Total cost": "Totale kosten",
  "Effective rate": "Effectief tarief",
  "Free solar": "Gratis zonne-energie",
  "Charge mode slots": "Laadmodus-tijdvakken",
  "Charging flows": "Laadstromen",
  "Grid charging cost": "Kosten netladen",
  "Average import price": "Gemiddelde importprijs",
  "EV battery SoC": "SoC accu auto",
  "Charging schedule": "Laadschema",
  "Built with native HiGHS + Chart.js + Tailwind. Changes run instantly.": "Gebouwd met native HiGHS + Chart.js + Tailwind. Wijzigingen worden direct uitgevoerd.",
  "Language": "Taal",
  "Language preference": "Taalvoorkeur",
  "English": "English",
  "Nederlands": "Nederlands",
  "Toggle theme": "Thema wisselen",
  "GitHub": "GitHub",
  "Choose strategy": "Kies een strategie",
  "Actual revenue chart option": "Werkelijke opbrengstgrafiekoptie",
  "Revenue chart option": "Opbrengstgrafiekoptie",
  "Plot the selected day’s cumulative actual or planned result": "Toon het cumulatieve werkelijke of geplande resultaat van de gekozen dag",
  "Choose day for power flows": "Kies een dag voor de energiestromen",
  "Choose date": "Kies een datum",
  "Choose DAY ACTUALS date": "Kies een dag voor Dagactuals",
  "Totals follow the displayed flows: actual plus planned remainder for today, actual for past days, planned for future days.": "Totalen volgen de getoonde stromen: vandaag werkelijk plus het resterende plan, voor eerdere dagen werkelijk en voor toekomstige dagen gepland.",
  "Plot cumulative revenue after import and battery wear; negative values are costs": "Toon de cumulatieve opbrengst na import en accuslijtage. Negatieve waarden zijn kosten.",
  "Export revenue minus import and battery wear costs": "Exportopbrengst min import- en accuslijtagekosten",
  "Recompute (⌘+Enter)": "Herberekenen (⌘+Enter)",
  "Grid": "Net",
  "Battery": "Accu",
  "From grid": "Van het net",
  "From battery": "Uit de accu",
  "From PV": "Van zonne-energie",
  "Grid charge": "Laden vanaf het net",
  "Grid/battery": "Net/accu",
  "Battery export": "Accu-export",
  "Fetch settings from Victron VRM": "Instellingen ophalen uit Victron VRM",
  "Close": "Sluiten",
  "Set to now": "Instellen op nu",
  "Set to end of current plan": "Instellen op einde huidig plan",
  "Clear time": "Tijd wissen",
  "Set arrival to end of plan": "Aankomst op einde plan instellen",
  "Clear arrival time": "Aankomsttijd wissen",
  "Set to end of plan": "Instellen op einde plan",
  "Electric vehicle": "Elektrische auto",
  "eGolf data is stale or unavailable": "eGolf-gegevens zijn verouderd of niet beschikbaar",
  "Toggle charging": "Laden aan- of uitzetten",
  "Correct tracked charger state; no pulse sent": "Geregistreerde laadpaalstatus corrigeren. Er wordt geen puls verstuurd.",
  "Corrects OptiVolt's tracked state only; it does not send a Shelly pulse": "Past alleen de door OptiVolt bijgehouden status aan. Er wordt geen Shelly-puls verstuurd.",
  "Toggle preheat": "Voorverwarmen aan- of uitzetten",
  "Column totals": "Kolomtotalen",
  "Unknown": "Onbekend",
  "Difference (pred − actual)": "Verschil (voorspeld − werkelijk)",
  "Battery → Grid": "Accu → net",
  "Battery → Load": "Accu → verbruik",
  "Battery → EV": "Accu → auto",
  "Solar → Load": "Zon → verbruik",
  "Solar → EV": "Zon → auto",
  "Solar → Battery": "Zon → accu",
  "Solar → Grid": "Zon → net",
  "Grid → Load": "Net → verbruik",
  "Grid → EV": "Net → auto",
  "Grid → Battery": "Net → accu",
  "Battery SoC (%)": "Accu-SoC (%)",
  "EV SoC (%)": "SoC auto (%)",
  "Buy price": "Inkoopprijs",
  "Sell price": "Verkoopprijs",
  "Price": "Prijs",
  "Price (€)": "Prijs (€)",
  "Revenue (€)": "Opbrengst (€)",
  "Rebalancing": "Herbalancering",
  "forecast": "voorspelling",
  "Active": "Actief",
  "Scheduled": "Gepland",
  "not recorded yet": "nog niet geregistreerd",
  "last known": "laatst bekende waarde",
  "Last known": "Laatst bekende waarde",
  "On": "Aan",
  "Yes": "Ja",
  "No": "Nee",
  "Disconnected": "Losgekoppeld",
  "Connected": "Aangesloten",
  "Charging from": "Laden vanaf",
  "Discharging to": "Ontladen naar",
  "Charging EV": "Auto laden",
  "Idle": "Inactief",
  "Plan updated and sent to Victron": "Plan bijgewerkt en naar Victron gestuurd",
  "Plan calculated locally": "Plan lokaal berekend",
  "Loaded existing plan": "Bestaand plan geladen",
  "Plan calculated, but display failed": "Plan berekend, maar weergeven is mislukt",
  "Settings error": "Instellingenfout",
  "Error": "Fout",
  "Error:": "Fout:",
  "Calculating…": "Berekenen…",
  "Updating…": "Bijwerken…",
  "Updating guard status…": "Status blokbewaking bijwerken…",
  "Guard status temporarily unavailable": "Status blokbewaking tijdelijk niet beschikbaar",
  "Refreshing system settings from VRM…": "Systeeminstellingen uit VRM ophalen…",
  "System settings saved from VRM.": "Systeeminstellingen opgeslagen vanuit VRM.",
  "VRM error:": "VRM-fout:",
  "No current slot data available.": "Geen gegevens voor het huidige tijdvak beschikbaar.",
  "Block recognition unavailable": "Blokherkenning niet beschikbaar",
  "Recognized charging block": "Herkend laadblok",
  "Recognized discharging block": "Herkend ontlaadblok",
  "Future charging block": "Toekomstig laadblok",
  "Future discharging block": "Toekomstig ontlaadblok",
  "No block recognized": "Geen blok herkend",
  "Planned battery power per schedule slot. Charging above zero, discharging below zero.": "Gepland batterijvermogen per tijdvak. Laden boven nul, ontladen onder nul.",
  "Lower-power block recognized at": "Blok met lager vermogen herkend bij",
  "This is a taper assumption, not a BMS measurement.": "Dit is een aanname op basis van vermogensafname, geen BMS-meting.",
  "high": "hoge",
  "low": "lage",
  "Consecutive slots in the same direction, including lower-power slots.": "Opeenvolgende tijdvakken in dezelfde richting, ook bij lager vermogen.",
  "These slots do not form a qualifying block from the active slot.": "Deze tijdvakken vormen vanaf het actieve tijdvak geen geldig blok.",
  "Preview only: targets are not adjusted before this block starts. ": "Alleen voorbeeld: doelen worden niet aangepast voordat dit blok begint. ",
  "Lower-power recognition uses the planned SoC at the start of this block (": "De herkenning van lager vermogen gebruikt de geplande SoC aan het begin van dit blok (",
  "), not a live BMS measurement.": "), niet een actuele BMS-meting.",
  "Consecutive planned slots in the same direction.": "Opeenvolgende geplande tijdvakken in dezelfde richting.",
  "Current slot": "Huidig tijdvak",
  "Slot ": "Tijdvak ",
  "Blue: charging · Orange: discharging · Grey: outside block. Bar heights show planned power, not live measurements.": "Blauw: laden · oranje: ontladen · grijs: buiten het blok. De balkhoogte toont gepland vermogen, geen actuele meting.",
  "Applied SoC target": "Toegepast SoC-doel",
  "Estimated next SoC target": "Geschat volgend SoC-doel",
  "Proposed SoC target": "Voorgesteld SoC-doel",
  "Lower": "Verlagen",
  "Raise": "Verhogen",
  "Keep": "Behouden",
  " from ": " van ",
  " to ": " naar ",
  " Estimate only; recalculated before any adjustment.": " Alleen een schatting; opnieuw berekend voordat iets wordt aangepast.",
  "Monitoring SoC;": "SoC bewaken;",
  "monitoring Victron DESS targets": "Victron DESS-doelen bewaken",
  "Victron SoC target": "Victron SoC-doel",
  "OptiVolt plan target": "OptiVolt-plandoel",
  "OptiVolt would": "OptiVolt zou",
  "lower": "verlagen",
  "raise": "verhogen",
  "Automatic adjustment blocked:": "Automatische aanpassing geblokkeerd:",
  "plan not confirmed as sent to Victron": "plan niet bevestigd als naar Victron verzonden",
  "Push schedule to Victron is off": "Schema naar Victron sturen staat uit",
  "Proposed target": "Voorgesteld doel",
  "nothing was written to Victron": "er is niets naar Victron geschreven",
  "Block recognition and proposed target": "Blokherkenning en voorgesteld doel",
  "are preview only; no targets were written": "zijn alleen een voorbeeld; er zijn geen doelen geschreven",
  "Monitoring SoC; future charging block recognized": "SoC bewaken; toekomstig laadblok herkend",
  "Monitoring SoC; future discharging block recognized": "SoC bewaken; toekomstig ontlaadblok herkend",
  "Monitoring SoC; no qualifying continuous block": "SoC bewaken; geen aaneengesloten blok herkend",
  "Monitoring SoC; no active schedule slot": "SoC bewaken; geen actief schema-tijdvak",
  "Monitoring SoC; no valid plan": "SoC bewaken; geen geldig plan",
  "Monitoring SoC; the charging block ends in this slot": "SoC bewaken; het laadblok eindigt in dit tijdvak",
  "Monitoring SoC; the discharging block ends in this slot": "SoC bewaken; het ontlaadblok eindigt in dit tijdvak",
  "Monitoring SoC; waiting for the charging target": "SoC bewaken; wachten op het laad-doel",
  "Monitoring SoC; waiting for the discharging target": "SoC bewaken; wachten op het ontlaad-doel",
  "Monitoring SoC; slot target is not at risk": "SoC bewaken; het doel voor dit tijdvak komt niet in gevaar",
  "Monitor: no valid OptiVolt plan": "Bewaken: geen geldig OptiVolt-plan",
  "Monitor: would raise the target for the charging block": "Bewaken: het doel voor het laadblok zou worden verhoogd",
  "Monitor: would lower the target for the discharging block": "Bewaken: het doel voor het ontlaadblok zou worden verlaagd",
  "SoC target adjusted for the current charging block": "SoC-doel aangepast voor het huidige laadblok",
  "SoC target adjusted for the current discharging block": "SoC-doel aangepast voor het huidige ontlaadblok",
  "Automatic adjustment blocked: Push schedule to Victron is off": "Automatische aanpassing geblokkeerd: schema naar Victron sturen staat uit",
  "Automatic adjustment blocked: plan not confirmed as sent to Victron": "Automatische aanpassing geblokkeerd: plan niet bevestigd als naar Victron verzonden",
  "The guard adjusts SoC targets, not battery power limits, and checks every minute.": "De blokbewaking past SoC-doelen aan, niet de vermogenslimieten, en controleert elke minuut.",
  "The active slot is idle or has simultaneous charging and discharging": "Het actieve tijdvak is inactief of laden en ontladen vinden tegelijk plaats",
  "The continuous block did not start with a high-power slot": "Het aaneengesloten blok begon niet met een tijdvak met hoog vermogen",
  "There is no consecutive charging slot; the planned end target is retained": "Er is geen aansluitend laadtijdvak; het geplande einddoel blijft behouden",
  "There is no consecutive discharging slot; the planned end target is retained": "Er is geen aansluitend ontlaadtijdvak; het geplande einddoel blijft behouden",
  "The plan target or maximum SoC leaves no higher target for this block": "Het plandoel of de maximale SoC laat geen hoger doel voor dit blok toe",
  "The plan target, block end reserve or minimum SoC leaves no lower target for this block": "Het plandoel, de reserve aan het blokeinde of de minimale SoC laat geen lager doel voor dit blok toe",
  "No adjustment is due until SoC comes within": "Er is geen aanpassing nodig totdat de SoC binnen",
  "percentage points of": "procentpunt van",
  "estimated next target": "geschat volgend doel",
  "recalculated when the guard next checks": "opnieuw berekend bij de volgende controle van de blokbewaking",
  "Planned power in the active slot is not enough to reach": "Het geplande vermogen in het actieve tijdvak is niet voldoende om",
  "before the slot ends": "te bereiken voordat het tijdvak eindigt",
  "nothing is written in monitor mode": "in de bewakingsmodus wordt niets weggeschreven",
  "Slots ": "Tijdvakken ",
  " form a future ": " vormen een toekomstig ",
  " block; preview only until the block becomes active": " blok; alleen een voorbeeld totdat het blok actief wordt",
  "No targets were written; the guard will re-evaluate the current block": "Er zijn geen doelen weggeschreven; de blokbewaking beoordeelt het huidige blok opnieuw",
  "SoC target ": "SoC-doel ",
  " is set for the consecutive ": " is ingesteld voor het aaneengesloten ",
  " block": " blok",
  "day actuals unavailable:": "dagactuals niet beschikbaar:",
  "Day actuals unavailable:": "Dagactuals niet beschikbaar:",
  "No planned power flows available for": "Geen geplande energiestromen beschikbaar voor",
  "Planned power flows and daily costs for": "Geplande energiestromen en dagkosten voor",
  "Partial plan for": "Gedeeltelijk plan voor",
  "; daily totals appear when the plan covers the full day.": "; dagtotalen verschijnen zodra het plan de hele dag dekt.",
  "Battery calibration/rebalancing planned": "Accukalibratie/herbalancering gepland",
  "Actual power flows for": "Werkelijke energiestromen voor",
  "Today (": "Vandaag (",
  ": actual through ": ": werkelijk tot ",
  ", planned after Now.": ", gepland na Nu.",
  " Planned costs and revenue through midnight included.": " Verwachte kosten en opbrengsten tot middernacht zijn inbegrepen.",
  " Planned costs and revenue included for ": " Verwachte kosten en opbrengsten inbegrepen voor ",
  "% of the remaining time.": "% van de resterende tijd.",
  " No planned costs or revenue available for the remaining time yet.": " Er zijn nog geen verwachte kosten of opbrengsten beschikbaar voor de resterende tijd.",
  " Partial data — ": " Gedeeltelijke gegevens — ",
  "grid": "net",
  "battery": "accu",
  "import price": "inkoopprijs",
  "export price": "verkoopprijs",
  "today": "vandaag",
  "yesterday": "gisteren",
  "tomorrow": "morgen",
  "charging": "laden",
  "discharging": "ontladen",
  "per phase": "per fase",
  "EV SoC": "SoC auto",
  "Import": "Inkoop",
  "Export": "Teruglevering",
  "Buy / Sell": "Inkoop / teruglevering",
  "Consumption forecast": "Verbruiksvoorspelling",
  "Solar forecast": "Zonne-energievoorspelling",
  "No active adjustments. Click or drag on the forecast chart to add one.": "Geen actieve aanpassingen. Klik of sleep op de voorspelling om er een toe te voegen.",
  "No predictors configured — add one to enable the load forecast.": "Geen voorspellers ingesteld. Voeg er een toe om de belastingvoorspelling in te schakelen.",
  "No sensors configured.": "Geen sensoren ingesteld.",
  "No EV charging in current plan.": "Geen EV-laden in het huidige plan.",
  "Mode —": "Modus —",
  "No schedule entries.": "Geen schema-items.",
  "No weekly targets configured.": "Geen weekdoelen ingesteld.",
  "Accuracy: ": "Nauwkeurigheid: ",
  "Failed to load EV trip presets": "Ritvoorinstellingen laden mislukt",
  "Select a time": "Selecteer een tijd",
  "Select a date": "Selecteer een datum",
  "Unknown error": "Onbekende fout",
  "Plan": "Plan",
  "Preparing the ": "Model voorbereiden: ",
  "Recommended: ": "Aanbevolen: ",
  "No valid ": "Geen geldige ",
  " solution was found.": " oplossing gevonden.",
  "no solution": "geen oplossing",
  " active": " actief",
  "Edit adjustment": "Aanpassing bewerken",
  "Current value:": "Huidige waarde:",
  "Display name": "Weergavenaam",
  "Derived sensor name": "Naam afgeleide sensor",
  "Remove predictor": "Voorspeller verwijderen",
  "Load forecast updated": "Belastingvoorspelling aangepast",
  "PV forecast updated": "Zonne-energievoorspelling aangepast",
  "Load forecast skipped": "Belastingvoorspelling overgeslagen",
  "PV forecast skipped": "Zonne-energievoorspelling overgeslagen",
  "Running load forecast…": "Belastingvoorspelling uitvoeren…",
  "Running PV forecast…": "Zonne-energievoorspelling uitvoeren…",
  "Stored data loaded": "Opgeslagen gegevens geladen",
  "Saving config…": "Instellingen opslaan…",
  "Save failed: ": "Opslaan mislukt: ",
  "Fetching HA data and running validation…": "HA-gegevens ophalen en validatie uitvoeren…",
  "Validation complete — ": "Validatie afgerond — ",
  " combinations evaluated": " combinaties geëvalueerd",
  "Predictor updated: ": "Voorspeller aangepast: ",
  "Failed to save predictor: ": "Opslaan van voorspeller mislukt: ",
  "Updated": "Aangepast",
  "updated": "aangepast",
  "Running...": "Bezig...",
  "Use": "Gebruiken",
  "Chart": "Grafiek",
  "At least one predictor is required": "Er is minstens één voorspeller nodig",
  "Remove sensor": "Sensor verwijderen",
  "Remove derived sensor": "Afgeleide sensor verwijderen",
  "Add term to ": "Term toevoegen aan ",
  "Remove term": "Term verwijderen",
  "Actual + Planned": "Werkelijk + gepland",
  "Realized": "Gerealiseerd",
  "↑ Sources": "↑ Bronnen",
  "↓ Draws": "↓ Verbruik",
  "Actual strategy": "Werkelijke strategie",
  "Planned strategy": "Geplande strategie",
  "Mixed during this hour": "Gemengd in dit uur",
  "Not recorded": "Niet vastgelegd",
  "Price forecast reliability — DA and 2DA": "Betrouwbaarheid prijsvoorspelling — DA en 2DA",
  "DA reliability": "DA-betrouwbaarheid",
  "2DA reliability": "2DA-betrouwbaarheid",
  "across": "over",
  "complete delivery days": "volledige leveringsdagen",
  "quarter-hours": "kwartieren",
  "no score yet.": "nog geen score.",
  "OptiVolt needs a complete forecast and actual price series for a delivery day.": "OptiVolt heeft een volledige voorspelling en werkelijke prijsreeks voor een leveringsdag nodig.",
  "largest daily error": "grootste dagfout",
  "not available yet.": "nog niet beschikbaar.",
  "unknown date": "onbekende datum",
  "WAPE on": "WAPE op",
  "For both scores, OptiVolt compares each forecast quarter-hour with the actual EPEX import price for the same interval. WAPE = 100% × sum of absolute errors / sum of absolute actual prices. Reliability = max(0%, 100% − WAPE). Higher is better; 100% means no measured deviation.": "Voor beide scores vergelijkt OptiVolt elk voorspeld kwartier met de werkelijke EPEX-inkoopprijs voor hetzelfde tijdvak. WAPE = 100% × som van de absolute fouten / som van de absolute werkelijke prijzen. Betrouwbaarheid = max(0%, 100% − WAPE). Hoger is beter; 100% betekent geen gemeten afwijking.",
  "DA uses the forecast preserved before all day-ahead prices for the delivery day were received. For 2DA, OptiVolt freezes the latest complete forecast available on the Amsterdam calendar date two days before delivery. Each is compared with actual prices once the full delivery-day price series is available.": "Voor DA gebruikt OptiVolt de voorspelling die is bewaard voordat alle day-aheadprijzen voor de leveringsdag binnen waren. Voor 2DA bewaart OptiVolt de meest recente volledige voorspelling van de Amsterdamse kalenderdag twee dagen vóór levering. Beide voorspellingen worden met de werkelijke prijzen vergeleken zodra de volledige prijsreeks voor de leveringsdag beschikbaar is.",
  "Each score uses up to its latest": "Elke score gebruikt maximaal de meest recente",
  "they are not necessarily consecutive": "deze dagen hoeven niet opeenvolgend te zijn",
  "The largest daily error is the highest daily WAPE in that sample": "De grootste dagfout is de hoogste dagelijkse WAPE in deze steekproef",
  "A score is neither a probability nor the percentage of quarter-hours predicted correctly": "Een score is geen kans en ook niet het percentage kwartieren dat juist is voorspeld",
  "Small absolute prices can increase relative error.": "Lage absolute prijzen kunnen de relatieve fout vergroten.",
  "These scores are not probabilities.": "Deze scores zijn geen kansen.",
  "No planned costs or revenue available for the remaining time yet.": "Er zijn nog geen verwachte kosten of opbrengsten beschikbaar voor de resterende tijd.",
  "Home Assistant pulse button found; its state is ignored": "Home Assistant-pulsknop gevonden. De knopstatus wordt genegeerd.",
  " · last known": " · laatst bekend",
  " · ongoing": " · bezig",
  " · last known; HA unavailable": " · laatst bekend; HA niet beschikbaar",
  "last caught up ": "liep ",
  " after Victron": " achter op Victron",
  " min ago": " min geleden",
  "Based on a recent paired vehicle SoC and range reading": "Gebaseerd op een recente combinatie van auto-SoC en actieradius",
  "Waiting for a fresh paired SoC/range reading or a manual range reference": "Wacht op een recente combinatie van SoC en actieradius of een handmatige referentie",
  "Current vehicle range reading paired with SoC captured ": "Actuele actieradius van de auto gekoppeld aan SoC, gemeten ",
  "Both configured outside-temperature sensors must have a fresh value before saving a range reference.": "Beide ingestelde buitentemperatuursensoren moeten een actuele waarde hebben voordat een actieradiusreferentie kan worden opgeslagen.",
  "Enter a valid app range between 0 and 1000 km.": "Vul een geldige actieradius uit de app in tussen 0 en 1000 km.",
  "Enter a value between 0 and 100%.": "Vul een waarde in tussen 0 en 100%.",
  "No tracked SoC yet. A valid vehicle reading will initialize it.": "Er is nog geen SoC bijgehouden. Een geldige meting van de auto initialiseert deze.",
  "Saving tracked SoC…": "Bijgehouden SoC opslaan…",
  "Could not update tracked SoC: ": "Bijgehouden SoC bijwerken mislukt: ",
  "Error: ": "Fout: ",
  "Charging started": "Laden gestart",
  "Charging ended": "Laden beëindigd",
  "Manual override until ": "Handmatige voorrang tot ",
  "Grid cost for EV charging (¢)": "Netkosten voor EV-laden (¢)",
  "Charge current per phase (Amps)": "Laadstroom per fase (A)",
  "Target SoC when ready": "Doel-SoC bij vertrek",
  "Column totals (kWh)": "Kolomtotalen (kWh)",
  " · not sent to Victron (": " · niet naar Victron gestuurd (",
  " · not sent to Victron": " · niet naar Victron gestuurd",
  "Choose a strategy": "Kies een strategie",
  "Version 3.2": "Versie 3.2",
  "Bar resolution": "Balkresolutie",
  "View range": "Weergaveperiode",
  "solar only": "alleen zon",
  "solar+grid": "zon + net",
  "fixed": "vast",
};

const PHRASES = Object.entries(NL).sort(([a], [b]) => b.length - a.length);
const PHRASE_MATCHERS = PHRASES
  .filter(([source, translated]) => source && source.length >= 3 && source !== translated)
  .map(([source, translated]) => {
    const startsWord = /^[\p{L}\p{N}_]/u.test(source);
    const endsWord = /[\p{L}\p{N}_]$/u.test(source);
    const escaped = source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matcher = new RegExp(`${startsWord ? "(?<![\\p{L}\\p{N}_])" : ""}${escaped}${endsWord ? "(?![\\p{L}\\p{N}_])" : ""}`, "gu");
    return [matcher, translated];
  });
const translationCache = new Map();
const TRANSLATION_CACHE_LIMIT = 10000;
const textOriginals = new WeakMap();
const textRendered = new WeakMap();
const attrOriginals = new WeakMap();
const attrRendered = new WeakMap();
const chartOriginals = new WeakMap();
const chartCallbackWrappers = new WeakMap();
let language = "en";
let observer = null;

export function getUiLanguage() {
  return language;
}

export function getUiLocale() {
  return language === "nl" ? "nl-NL" : "en-GB";
}

function normalized(value) {
  return String(value).replace(/\s+/g, " ").trim();
}

function translateText(value, target = language) {
  const raw = String(value ?? "");
  if (target !== "nl" || !raw.trim()) return raw;
  const trimmed = raw.trim();
  if (/^(?:[a-z0-9_]+\.)+[a-z0-9_]+$/i.test(trimmed) || /^(?:https?:\/\/|wss?:\/\/)/i.test(trimmed)) return raw;
  const cached = translationCache.get(raw);
  if (cached !== undefined) return cached;
  const leading = raw.match(/^\s*/)?.[0] ?? "";
  const trailing = raw.match(/\s*$/)?.[0] ?? "";
  const core = raw.slice(leading.length, raw.length - trailing.length || undefined);
  const exact = NL[normalized(core)];
  let translated;
  if (exact !== undefined) {
    translated = `${leading}${exact}${trailing}`;
  } else {
    let result = core;
    for (const [matcher, replacement] of PHRASE_MATCHERS) result = result.replace(matcher, replacement);
    translated = `${leading}${result}${trailing}`;
  }
  if (translationCache.size >= TRANSLATION_CACHE_LIMIT) translationCache.delete(translationCache.keys().next().value);
  translationCache.set(raw, translated);
  return translated;
}

function translateTextNode(node) {
  if (node.parentElement?.closest("[data-i18n-skip],script,style,svg")) return;
  const current = node.nodeValue ?? "";
  const previous = textRendered.get(node);
  const canonical = previous === current ? textOriginals.get(node) : current;
  textOriginals.set(node, canonical);
  const translated = translateText(canonical);
  if (translated !== current) node.nodeValue = translated;
  textRendered.set(node, translated);
}

function translateAttribute(element, attribute) {
  if (element.closest?.("[data-i18n-skip]")) return;
  const current = element.getAttribute(attribute);
  if (current == null || !current.trim()) return;
  let originals = attrOriginals.get(element);
  let rendered = attrRendered.get(element);
  if (!originals) { originals = new Map(); attrOriginals.set(element, originals); }
  if (!rendered) { rendered = new Map(); attrRendered.set(element, rendered); }
  const canonical = rendered.get(attribute) === current ? originals.get(attribute) : current;
  originals.set(attribute, canonical);
  const translated = translateText(canonical);
  if (translated !== current) element.setAttribute(attribute, translated);
  rendered.set(attribute, translated);
}

function translateSubtree(root) {
  if (!root) return;
  if (root.nodeType === Node.TEXT_NODE) {
    translateTextNode(root);
    return;
  }
  if (root.nodeType === Node.ELEMENT_NODE) {
    for (const attr of ["title", "aria-label", "placeholder", "alt"]) translateAttribute(root, attr);
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) translateTextNode(node);
  if (root.querySelectorAll) {
    root.querySelectorAll("[title], [aria-label], [placeholder], [alt]").forEach(element => {
      for (const attr of ["title", "aria-label", "placeholder", "alt"]) translateAttribute(element, attr);
    });
  }
}

function localizeValue(value) {
  if (typeof value === "string") return translateText(value);
  if (Array.isArray(value)) return value.map(localizeValue);
  if (value && typeof value === "object" && typeof value.text === "string") {
    return { ...value, text: translateText(value.text) };
  }
  return value;
}

function setLocalizedProperty(object, property) {
  const value = object?.[property];
  if (value == null) return;
  let originalMap = chartOriginals.get(object);
  if (!originalMap) { originalMap = new Map(); chartOriginals.set(object, originalMap); }
  const stored = originalMap.get(property);
  const canonical = stored && stored.rendered === value ? stored.original : value;
  const translated = localizeValue(canonical);
  originalMap.set(property, { original: canonical, rendered: translated });
  object[property] = translated;
}

function wrapChartCallback(object, property) {
  const current = object?.[property];
  if (typeof current !== "function") return;
  let wrappers = chartCallbackWrappers.get(object);
  if (!wrappers) { wrappers = new Map(); chartCallbackWrappers.set(object, wrappers); }
  if (wrappers.get(property)?.wrapper === current) return;
  const original = current.__optivoltOriginalCallback ?? current;
  const wrapper = function (...args) {
    return localizeValue(original.apply(this, args));
  };
  wrapper.__optivoltOriginalCallback = original;
  wrappers.set(property, { original, wrapper });
  object[property] = wrapper;
}

function localizeChart(chart) {
  if (!chart) return;
  if (Array.isArray(chart.data?.labels)) setLocalizedProperty(chart.data, "labels");
  for (const dataset of chart.data?.datasets ?? []) setLocalizedProperty(dataset, "label");
  for (const scale of Object.values(chart.options?.scales ?? {})) {
    if (scale?.title) setLocalizedProperty(scale.title, "text");
    if (scale?.ticks) wrapChartCallback(scale.ticks, "callback");
  }
  if (chart.options?.plugins?.title) setLocalizedProperty(chart.options.plugins.title, "text");
  const tooltipCallbacks = chart.options?.plugins?.tooltip?.callbacks;
  if (tooltipCallbacks) {
    for (const property of Object.keys(tooltipCallbacks)) wrapChartCallback(tooltipCallbacks, property);
  }
}

function refreshCharts() {
  const instances = window.Chart?.instances;
  if (!instances) return;
  for (const chart of Object.values(instances)) {
    localizeChart(chart);
    chart.update("none");
  }
}

const chartI18nPlugin = {
  id: "optivolt-i18n",
  beforeUpdate(chart) { localizeChart(chart); },
};

function applyLanguage() {
  document.documentElement.lang = language === "nl" ? "nl-NL" : "en";
  translateSubtree(document.documentElement);
  refreshCharts();
  window.dispatchEvent(new CustomEvent("optivolt:languagechange", { detail: { language, locale: getUiLocale() } }));
}

export function t(text) {
  return translateText(text);
}

export function initI18n() {
  try {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    language = SUPPORTED_LANGUAGES.has(stored) ? stored : "en";
  } catch {
    language = "en";
  }
  const selector = document.getElementById("app-language");
  if (window.Chart?.register && !window.Chart.registry?.plugins?.get?.("optivolt-i18n")) {
    window.Chart.register(chartI18nPlugin);
  }
  if (selector) {
    selector.value = language;
    selector.addEventListener("change", () => {
      const next = SUPPORTED_LANGUAGES.has(selector.value) ? selector.value : "en";
      language = next;
      try { localStorage.setItem(LANGUAGE_STORAGE_KEY, language); } catch { /* Keep the current tab language. */ }
      applyLanguage();
    });
  }
  applyLanguage();
  if (!observer && document.documentElement) {
    observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === "characterData") translateTextNode(record.target);
        for (const node of record.addedNodes ?? []) translateSubtree(node);
        if (record.type === "attributes" && ["title", "aria-label", "placeholder", "alt"].includes(record.attributeName)) {
          translateAttribute(record.target, record.attributeName);
        }
      }
    });
    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["title", "aria-label", "placeholder", "alt"],
    });
  }
  window.optivoltT = t;
  window.optivoltLocale = getUiLocale;
}
