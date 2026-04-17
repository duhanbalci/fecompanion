# Spacing Overlay — Figma Dev Mode Plugin

Figma Dev Mode'da seçtiğin frame'lerin auto-layout gap ve padding değerlerini tek ekranda görsel olarak gösterir. Tek tıkla annotated PNG indirir, Claude/AI'a atıp browser'daki render ile karşılaştırabilirsin.

## Özellikler
- **Sadece seçtiğin** frame'ler için çalışır (tek veya birden fazla)
- Nested tüm auto-layout'ları recursive dolaşır
- Pembe etiket = gap (itemSpacing), Mavi etiket = padding
- Download PNG butonuyla annotated screenshot çıkarır
- Gap ve padding'leri ayrı ayrı aç/kapa yapabilirsin (yoğun tasarımlarda üst üste binmeyi önlemek için)

## Kurulum

1. **Figma Desktop app** kullan (web'de development plugin yüklenmiyor)
2. Bu zip'i bir yere çıkar
3. Figma'da bir dosya aç
4. Üst menü → **Plugins → Development → Import plugin from manifest...**
5. Çıkardığın klasördeki `manifest.json`'u seç
6. Dev mode'a geç (sağ üstteki toggle)

## Kullanım

1. Canvas'ta bir veya birden fazla frame seç
2. Sağ Inspect panel → **Plugins** sekmesi → **Spacing Overlay**
3. Plugin UI'ında seçtiğin frame'ler render olur, üstünde gap/padding değerleri yazar
4. **Download PNG** → Claude Code'a at

## Notlar

- Dev seat'te çalışır, setter kullanmaz (canvas'a dokunmaz)
- `exportAsync` gerekir; organizasyonda export yasağı varsa image gelmez ama etiketler yine çizilir
- Selection değiştiğinde otomatik yenilenir
