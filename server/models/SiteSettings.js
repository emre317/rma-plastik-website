import mongoose from 'mongoose';

const str = (maxlength = 300) => ({ type: String, trim: true, default: '', maxlength });

/* Single document with the company contact details shown on the site */
const siteSettingsSchema = new mongoose.Schema(
  {
    singleton: { type: String, default: 'site', unique: true },

    phoneDisplay: str(40),
    phone: str(30),
    email: str(254),
    whatsapp: str(20),

    addressStreet: str(200),
    addressDistrict: str(120),
    addressCountry: str(80),

    linkedin: str(),
    instagram: str(),
    youtube: str(),
    instagramHandle: str(80),
    youtubeHandle: str(80),

    // Product photos on the site (client/src/data/features.js); off until switched on
    productZoom: { type: Boolean, default: false },
    product3d: { type: Boolean, default: false },

    // Offer document (admin only, never published on the site)
    companyLegalName: str(200),
    // Tax office and number: the document writes the labels in its own language
    taxOffice: str(120),
    taxNumber: str(40),
    // Older free-text versions, used only while the fields above are empty
    taxInfo: str(160),
    offerBankInfo: str(800),
    // Bank accounts printed on the proforma as a table (headings in the document's language)
    offerBankAccounts: {
      type: [
        new mongoose.Schema(
          {
            bank: str(120),
            branch: str(120),
            accountName: str(160),
            currency: str(10),
            iban: str(60),
            swift: str(20),
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    offerTerms: str(10000),
    // Default general terms of English / Arabic proformas (Arabic falls back to English)
    offerTermsEn: str(10000),
    offerTermsAr: str(10000),

    // One-time catalogue changes already applied (services/catalogueMigrations.js)
    catalogueMigrations: { type: [String], default: [] },

    // Publishing bookkeeping
    contentChangedAt: { type: Date, default: null },
    publishedAt: { type: Date, default: null },
    // Only one publish at a time: id of the running job and when it took the lock
    publishLock: { type: String, default: '' },
    publishLockAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const SiteSettings = mongoose.model('SiteSettings', siteSettingsSchema);

export async function getSiteSettings() {
  return (
    (await SiteSettings.findOne({ singleton: 'site' })) ||
    SiteSettings.create({ singleton: 'site' })
  );
}

export async function markContentChanged() {
  await SiteSettings.updateOne(
    { singleton: 'site' },
    { $set: { contentChangedAt: new Date() } },
    { upsert: true }
  );
}

export default SiteSettings;
