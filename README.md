# DirençHarita

**Antibiyotik Direnç Mutasyon Peyzajı, İşaret Epistazisi & Çapraz Duyarlılık Simülatörü**  
*(Antibiotic Resistance Mutation Landscape, Sign Epistasis & Collateral Sensitivity Simulator)*

Sıfır derleme (zero-build) saf **HTML5 + CSS3 + ES6 Modules** mimarisiyle hazırlanmış etkileşimli evrimsel biyoloji ve farmakodinamik araştırma/eğitim simülatörüdür. GitHub Pages ve yerel HTTP sunucuları (`python -m http.server`) üzerinde doğrudan çalışır.

---

## Bilimsel Modüller ve Kesin Algoritmalar

### 1. 5-Lokus Hiperküp Uyum Peyzajı ($Q_5$: $2^5 = 32$ Genotip, $5! = 120$ Evrimsel Yol)
Weinreich ve ark. (*Science* 2006, **PMID 16601193**) tarafından ortaya konan 5-lokuslu TEM-1 $\beta$-laktamaz mutasyon peyzajı paradigmasından esinlenerek, $L_1 \dots L_5$ ikili lokusları üzerinde tam kombinatorik analiz gerçekleştirir:

- **Uyum Fonksiyonu:** $f(g) = \log_2(\text{MIC}_g)$ (`00000` yaban tipten `11111` beşli mutanta kadar).
- **120 En Kısa Yol Denetimi:** `00000 → 11111` arasındaki tüm $5! = 120$ mutasyon permütasyonu taranarak kesinlikle monoton artan (*erişilebilir*) yollar ve en sık darboğaz adımları tespit edilir.
- **Canlı Genotip MIC Editörü:** Hiperküpten herhangi bir düğüme tıklayarak (veya bit anahtarlarını çevirerek) o genotipin $\log_2(\text{MIC})$ ya da MIC ($\mu\text{g/mL}$) değerini gerçek zamanlı düzenleyebilir; 120 yol, 80 epistazi karesi ve SSWM olasılıklarının anlık değişimini izleyebilirsiniz.
- **3 Parametrik Mekanistik Preset** *(ham deneysel Tablo S1 ölçümü değildir; kavramları göstermek için kalibre edilmiş mekanistik modellerdir)*:
  1. **Şiddetli İşaret Epistazisi (TEM-Benzeri Darboğaz):** Tam `18 / 120` erişilebilir yol, tek küresel zirve (`11111`), 28 işaret epistazisi karesi.
  2. **Karşılıklı İşaret Epistazisi (Yerel Zirve Tuzağı):** `d=2` konumunda (`11000`) yerel tuzak zirvesi, 18 karşılıklı işaret epistazisi karesi; SSWM popülasyonlarının `%57,1`’i yerel zirvede hapsolur.
  3. **Pürüzsüz Toplamsal Birikim (Kontrol):** `120 / 120` erişilebilir yol, `80 / 80` kesin toplamsal kare ($\varepsilon = 0$).

### 2. 80-Kare Epistazi Ayrıştırması & SSWM Markov Zinciri
- **Tüm $\binom{5}{2} \cdot 2^3 = 80$ İki-Boyutlu Hiperküp Karesi:** Her $(g_{00}, g_{10}, g_{01}, g_{11})$ karesi için epistatik sapma $\varepsilon = f_{11} - f_{10} - f_{01} + f_{00}$ ve her iki lokusta işaret terslenmesi kontrol edilerek **Toplamsal**, **Büyüklük Epistazisi**, **Tek Yönlü İşaret Epistazisi** ve **Karşılıklı İşaret Epistazisi** sınıflarına ayrılır.
- **Güçlü Seçilim – Zayıf Mutasyon (SSWM) Yokuş-Yukarı DAG Zinciri:**
  - *Orantılı Seçilim (Haldane / Gillespie):*
    $$P(i \to j) = \frac{\max(0, f_j - f_i)}{\sum_{k \in N(i)} \max(0, f_k - f_i)}$$
  - *Eşit Olasılıklı Faydalı Adım (Null):*
    $$P(i \to j) = \frac{\mathbb{I}(f_j > f_i)}{|\{k \in N(i) : f_k > f_i\}|}$$
  - Tam düğüm ziyaret olasılıkları $\pi(g)$, kenar akıları $\Phi(i \to j)$, zirve soğurma dağılımları, Shannon entropisi $H = -\sum P(w)\log_2 P(w)$ ve etkin yol sayısı $N_{\text{eff}} = 2^H$ hesaplanır.

### 3. Çapraz Duyarlılık & 2-İlaç Döngüsü RK4 ODE Simülatörü
Imamovic & Sommer (*Sci Transl Med* 2013, **PMID 24068739**) çapraz duyarlılık (*collateral sensitivity*) ağları kavramına dayalı 4 alt-popülasyonlu ($S, R_A, R_B, R_{AB}$) ekolojik rekabet ODE sistemi, ilaç geçiş sınırlarına ($t = n\tau$) tam hizalanan 4. mertebe Runge-Kutta (RK4) çözücüyle integre edilir:

- **Kritik Çapraz Duyarlılık Eşiği:**
  $$\gamma_{\text{krit}} = \frac{2 r (1 - c_A)}{\delta_0} - (1 + \rho)$$
  $\gamma > \gamma_{\text{krit}}$ olduğunda tek-dirençlilerin log-faz döngü üssü $\bar{\lambda} < 0$ olur ve monoterapi A başarısız olurken çapraz duyarlılık döngüsü popülasyonu eradikasyona sürükler; ancak değişim periyodu $\tau$ çok uzun seçilirse ilk pencerede $R_{AB}$ ortaya çıkıp kaçabilir.

---

## Çalıştırma (Zero-Build)

```bash
# Yerel geliştirme sunucusu
python -m http.server 8080
# Tarayıcıda açın: http://localhost:8080
```

GitHub Pages üzerinde doğrudan statik dosya olarak yayımlanabilir; harici JavaScript bağımlılığı yoktur.

---

## Dosya Yapısı

- `index.html` — Semantik 2 sütunlu kartografik çalışma masası & 3 laboratuvar paneli
- `styles.css` — Taktik kartografik evrim laboratuvarı teması (`#1F2421`, `#F6F3EC`, `#2D5A27`, `#C2410C`, `#B45309`, `#0F766E`)
- `js/i18n.js` — Türkçe (varsayılan) ve İngilizce anlık dil sözlüğü
- `js/engine.js` — 5-lokus kombinatorik, 80-kare epistazi, SSWM Markov zinciri, RK4 ODE çözücü & JSON denetim dışa aktarımı
- `js/canvas_hypercube.js` — Yüksek-DPI etkileşimli 6-katmanlı 32-düğüm hiperküp kanvası
- `js/canvas_cycling.js` — Yüksek-DPI ilaç döngüsü zaman serisi kanvası (`Log₁₀` / Doğrusal görünüm)
- `js/main.js` — Durum yönetimi ve etkileşim denetleyicisi
- `LICENSE` — Tüm Hakları Saklıdır (`© 2026 Sefa Yılmaz (@sefayilmaz-bio)`)

---

## Doğrulanmış Bilimsel Referanslar

1. Weinreich DM, Delaney NF, DePristo MA, Hartl DL. *Darwinian evolution can follow only very few mutational paths to fitter proteins.* **Science.** 2006;312(5770):111-114. [PMID: 16601193](https://pubmed.ncbi.nlm.nih.gov/16601193/)
2. Imamovic L, Sommer MOA. *Use of collateral sensitivity networks to design drug cycling protocols that avoid resistance development.* **Sci Transl Med.** 2013;5(204):204ra132. [PMID: 24068739](https://pubmed.ncbi.nlm.nih.gov/24068739/)

---

## Sorumluluk Reddi

> **Araştırma & eğitim amaçlıdır; klinik tanı veya tedavi aracı değildir.**  
> Peyzaj presetleri parametrik mekanistik modellerdir ve ham klinik/deneysel ölçüm tabloları olarak yorumlanmamalıdır.

© 2026 **Sefa Yılmaz (@sefayilmaz-bio)** — Tüm Hakları Saklıdır.
