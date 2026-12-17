// An in-memory STAND-IN for the PricingConfig Mongoose model (only what pricingStore.js calls).
export const fakePricingModel = () => {
  let doc = null;
  const lean = (v) => ({ lean: async () => (v === null ? null : structuredClone(v)) });
  return {
    get doc() { return doc; },
    findOne: () => lean(doc),
    updateOne: async (_f, update) => { if (!doc) doc = { _id: "global", ...structuredClone(update.$setOnInsert) }; },
    findOneAndUpdate: (filter, update) => {
      if (!doc || doc.version !== filter.version) return lean(null);
      doc.inr = update.$set.inr; doc.regions = update.$set.regions; doc.updatedAt = update.$set.updatedAt; doc.source = update.$set.source;
      doc.version += update.$inc.version;
      doc.history = [...doc.history, ...update.$push.history.$each].slice(update.$push.history.$slice);
      return lean(doc);
    },
  };
};
