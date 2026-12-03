<div align="center">

# 【課程作業】恩尼格瑪機模擬與純密文破解：<br>以 Quadgram 統計搜尋轉子與插線板設定

**賴鉑崴（Bo-Wei Lai）**

國立陽明交通大學 科技管理研究所 · 機器學習演算法與應用 作業五（個人作業）<br>指導老師：李昕潔（Shin-Jye Lee）· 2026 年 2 月 – 6 月

**[線上互動版](https://s9988766-creator.github.io/CourseProject-enigma/)**（瀏覽器直接加解密與破解）

[![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/drive/1HQZCQDjtv5g_ldaUZQ0z-Zz_UIl_UQJc?usp=sharing)
[![Corpus](https://img.shields.io/badge/Corpus-NLTK%20Gutenberg-6f42c1.svg)](https://www.nltk.org/nltk_data/)

</div>

---

實作一台 **Enigma I 模擬器**，並在**不知道任何明文**的情況下嘗試破解密文：先枚舉轉子順序與起始位置，用英文 quadgram 分數排序，再以爬山法搜尋插線板。兩次各 900 字母的測試中，5 對插線的設定**完整找回**，6 對插線的一次**失敗**。

| | 插線板 | 找回的設定 | 明文字母正確率 | 時間 |
|---|---|---|---|---|
| 1 | 5 對 | 轉子順序、起始位置、插線板全部正確 | **100%** | 約 100 秒 |
| 2 | 6 對 | 轉子順序錯誤 | 5.7% | 約 100 秒 |

## 研究問題

二戰時 Bletchley Park 的 Bombe 依賴**已知明文**（crib）排除錯誤設定。本作業想回答：

1. 只靠「英文有固定的統計特徵」，能不能從密文本身找回機器設定？
2. 轉子設定可以暴力枚舉，但插線板組合數太大，貪婪搜尋夠不夠用？

| 面向 | Bletchley Park / Bombe | 本作業 |
|---|---|---|
| 攻擊類型 | 已知明文攻擊 | 純密文攻擊 |
| 核心依據 | crib 與密文之間的邏輯矛盾 | 解密結果像不像英文 |
| 插線板 | 由 menu 與 diagonal board 推導 | 爬山法逐對加入 |
| 短密文 | crib 對得上仍可能成功 | 統計樣本不足，容易失敗 |

## 資料

- **語料**：NLTK Gutenberg corpus，18 本公版英文書，保留字母後約 893 萬字母
- **語言模型**：84,316 個不同 quadgram 的 log-probability；語料中沒出現的 quadgram 給固定下限值
- **假設已知**：反射器（B）與 ring setting（`AAA`）

## 方法

### 模擬器

轉子 I–V、反射器 B / C、ring setting、插線板，包含中轉子的 double-stepping。Notebook 內以已知向量（`AAAAA` → `BDZGO`）與「加密後再解密回原文」做自我測試。

### 破解

| 階段 | 作法 |
|---|---|
| Phase 1 | 枚舉轉子順序與起始位置（3 顆轉子時共 6 × 26³ = 105,456 組），不接插線板，以前 300 個字母的 quadgram 分數排序，保留前 20 名 |
| Phase 2 | 對每個候選用整段密文做爬山：每輪加入分數提升最多的一對字母，再移除拿掉後分數更高的舊配對，最多 8 對 |

早期版本（v1）使用 trigram、小型內嵌語料，並以 IoC 與 chi-squared 先做粗篩；繳交的版本（v3）改用 quadgram、較大的語料，並在 Phase 1 直接以 quadgram 評分。這個 Phase 1 的選擇在有插線板時並不理想，見下方「後續改進」。

## 結果

測試條件：轉子池 I、II、III，反射器 B，ring `AAA`，明文 900 字母。

| 測試 | | 轉子順序 | 起始位置 | 插線板 |
|---|---|---|---|---|
| 1 | 真值 | II III I | QEV | AT BS DE FG HI |
| 1 | 找回 | II III I | QEV | FG AT DE HI BS |
| 2 | 真值 | III I II | MCK | QW ER TY UI OP AS |
| 2 | 找回 | III II I | MIU | IN DU BM HR PS QV |

### 觀察

- 插線板配對是對稱且與順序無關的，所以測試 1 找回的設定與真值等價。
- 測試 2 在轉子順序就錯了。推測原因是 Phase 1 評分時沒有插線板，對數越多，正確轉子設定的分數越低，越容易排不進前 20 名。本作業沒有另外實驗驗證這一點。

## 後續改進：Phase 1 改用重合指數（IoC）

製作互動版時發現，作業版本在 Phase 1 不接插線板就用 quadgram 評分，正確的轉子設定很容易排不進前 20 名。改用**重合指數**排序（Phase 2 仍用 quadgram 爬山、最多 10 對、Phase 1 使用最多 1000 字母）後：

| 插線對數（961 字母） | quadgram Phase 1（前 300 字母，最多 8 對） | IoC Phase 1 |
|---|---|---|
| 5 | 7/10 | 10/10 |
| 7 | 1/10 | 10/10 |

IoC 版本在不同密文長度下的成功次數：

| 插線對數 | 150 字母 | 300 | 500 | 961 |
|---|---|---|---|---|
| 3 | 10/10 | 10/10 | 10/10 | 10/10 |
| 5 | 7/10 | 10/10 | 10/10 | 10/10 |
| 7 | 0/10 | 6/10 | 7/10 | 10/10 |

961 字母、10 對插線時只有 1/10。條件：轉子池 I、II、III，反射器 B，ring `AAA`，隨機的轉子順序、起始位置與插線；明文是一段語料以外的英文；成功定義為明文字母正確率超過 95%。每格僅 10 次、只用一段明文，數字應視為趨勢。

兩組比較同時改變了評分方式、採樣長度與插線對數上限，沒有逐一拆開；也沒有測試 v1 的 IoC 加 chi-squared 組合。上面「結果」與「限制」描述的是作業繳交版本。

## 限制

- **只有兩次測試**，不能估計成功率，也不能斷定插線對數的臨界值。
- **測試明文取自建立語言模型的同一語料**，結果偏樂觀。
- 反射器與 ring setting 假設已知；實際的搜尋空間大得多。
- 爬山法可能停在局部最佳解。
- 互動介面建議密文超過 800 字母。

## 專案結構

```
CourseProject-enigma/
├── README.md
├── HW5_Enigma.ipynb    # 作業繳交版：模擬器、互動加解密介面、破解流程
├── index.html          # 線上互動版介面
├── enigma.js           # 模擬器與破解（JavaScript 移植，含 IoC 選項）
├── quad.js             # 由 Gutenberg 語料算出的 quadgram 次數
└── test_cracker.py     # 重現上面兩次測試
```

## 環境與重現

在 Colab 依序執行各 cell 即可使用互動介面。本機重現測試：

```bash
pip install nltk
python test_cracker.py
```

第一次執行會下載 Gutenberg 語料。
