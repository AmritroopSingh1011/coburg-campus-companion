-- Transcribed from the same legend on 07.12.2026. 18 rows.
--
-- Code 11 reads "übermässigem" in the source, with ss. It is seeded that way.
-- Corrected German here would be a silent divergence from the published text.

INSERT INTO additives (code, name_de) VALUES
  ('1', 'mit Farbstoff'),
  ('2', 'mit Konservierungsstoff'),
  ('3', 'mit Antioxidationsmittel'),
  ('4', 'mit Geschmacksverstärker'),
  ('5', 'geschwefelt'),
  ('6', 'geschwärzt'),
  ('7', 'gewachst'),
  ('8', 'mit Phosphat'),
  ('9', 'mit Süßungsmittel'),
  ('10', 'enthält eine Phenylalaninquelle'),
  ('11', 'kann bei übermässigem Verzehr abführend wirken'),
  ('12', 'coffeinhaltig'),
  ('13', 'chininhaltig'),
  ('14', 'mit Säuerungsmittel'),
  ('15', 'mit Verdickungsmittel'),
  ('16', 'Stabilisator'),
  ('17', 'mit Alkohol'),
  ('18', 'Säureregulator')
ON CONFLICT (code) DO UPDATE SET
  name_de = EXCLUDED.name_de;
