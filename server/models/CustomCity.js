import mongoose from 'mongoose';

// User-added cities that aren't in the client's static state→city list (indiaLocations.js).
// Deliberately holds only the additions, not a mirror of the full static list — the
// frontend merges the two. Case-insensitive de-dup via `cityLower` prevents "Pune" and
// "pune" both getting added as distinct entries by different counselors.
const customCitySchema = new mongoose.Schema(
  {
    state: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    cityLower: { type: String, required: true, trim: true, lowercase: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', default: null },
  },
  { timestamps: true }
);

customCitySchema.pre('validate', function setCityLower() {
  if (this.city) this.cityLower = this.city.toLowerCase();
});

customCitySchema.index({ state: 1, cityLower: 1 }, { unique: true });

export default mongoose.model('CustomCity', customCitySchema);
