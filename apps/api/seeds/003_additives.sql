-- German: transcribed from the same Studierendenwerk legend on 07.12.2026.
-- 18 rows.
--
-- Code 11 reads "übermässigem" in the source, with ss. It is seeded that way.
-- Corrected German here would be a silent divergence from the published text.
--
-- English: codes 9, 10 and 11 are the official wording of Annex III of
-- Regulation (EU) No 1169/2011 (entries 2.1, 2.3 and 2.4), which happens to
-- cover these three declarations. The other fifteen are our own translations:
-- the German phrases come from national additive labelling rules, which have
-- no official English text. British spelling throughout, to match Annex III.

INSERT INTO additives (code, name_de, name_en) VALUES
  ('1', 'mit Farbstoff', 'with colouring'),
  ('2', 'mit Konservierungsstoff', 'with preservative'),
  ('3', 'mit Antioxidationsmittel', 'with antioxidant'),
  ('4', 'mit Geschmacksverstärker', 'with flavour enhancer'),
  ('5', 'geschwefelt', 'sulphured'),
  ('6', 'geschwärzt', 'blackened'),
  ('7', 'gewachst', 'waxed'),
  ('8', 'mit Phosphat', 'with phosphate'),
  ('9', 'mit Süßungsmittel', 'with sweetener(s)'),
  ('10', 'enthält eine Phenylalaninquelle', 'contains a source of phenylalanine'),
  ('11', 'kann bei übermässigem Verzehr abführend wirken', 'excessive consumption may produce laxative effects'),
  ('12', 'coffeinhaltig', 'contains caffeine'),
  ('13', 'chininhaltig', 'contains quinine'),
  ('14', 'mit Säuerungsmittel', 'with acidifier'),
  ('15', 'mit Verdickungsmittel', 'with thickener'),
  ('16', 'Stabilisator', 'stabiliser'),
  ('17', 'mit Alkohol', 'with alcohol'),
  ('18', 'Säureregulator', 'acidity regulator')
ON CONFLICT (code) DO UPDATE SET
  name_de = EXCLUDED.name_de,
  name_en = EXCLUDED.name_en;
