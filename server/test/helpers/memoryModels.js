/*
  In-memory stand-ins for Mongoose models used by the tests (no MongoDB
  needed). Only the calls the code under test makes are supported.
*/
const get = (doc, key) => key.split('.').reduce((value, part) => (value == null ? value : value[part]), doc);

function matches(doc, filter = {}) {
  return Object.entries(filter).every(([key, condition]) => {
    if (key === '$or') return condition.some((part) => matches(doc, part));
    const value = get(doc, key);
    if (condition instanceof RegExp) return condition.test(String(value ?? ''));
    if (condition && typeof condition === 'object' && !(condition instanceof Date)) {
      if ('$in' in condition) return condition.$in.includes(value);
      if ('$nin' in condition) return !condition.$nin.includes(value);
      if ('$ne' in condition) return String(value) !== String(condition.$ne);
      // Range operators may come together ({ $gte, $lte })
      const range = ['$gt', '$gte', '$lt', '$lte'].filter((op) => op in condition);
      if (range.length) {
        if (value == null) return false;
        return range.every((op) => (op === '$gt' ? value > condition.$gt : op === '$gte' ? value >= condition.$gte : op === '$lt' ? value < condition.$lt : value <= condition.$lte));
      }
    }
    if (condition === null) return value == null;
    // An array field matches when one of its elements does (as in MongoDB)
    if (Array.isArray(value) && !Array.isArray(condition)) return value.includes(condition);
    // Ids compare by string value, not by reference (ObjectId vs. string, etc.)
    if (key === '_id' || key.endsWith('._id')) return String(value) === String(condition);
    return value === condition;
  });
}

/* Applies a Mongo-style update (plain fields, or $set/$push/$pull/$inc) to a document in place */
function applyUpdate(doc, update) {
  const keys = Object.keys(update);
  if (!keys.length || !keys.every((key) => key.startsWith('$'))) {
    doc.set(update);
    return;
  }
  if (update.$set) doc.set(update.$set);
  if (update.$inc) {
    Object.entries(update.$inc).forEach(([key, amount]) => doc.set(key, (get(doc, key) || 0) + amount));
  }
  if (update.$push) {
    Object.entries(update.$push).forEach(([key, value]) => {
      const arr = get(doc, key);
      if (Array.isArray(arr)) arr.push(value);
    });
  }
  if (update.$pull) {
    Object.entries(update.$pull).forEach(([key, condition]) => {
      const arr = get(doc, key);
      if (!Array.isArray(arr)) return;
      for (let i = arr.length - 1; i >= 0; i -= 1) {
        if (matches(arr[i], condition)) arr.splice(i, 1);
      }
    });
  }
}

function query(list) {
  const result = {
    sort(spec) {
      const [[key, dir]] = Object.entries(spec);
      list = [...list].sort((a, b) => (get(a, key) > get(b, key) ? dir : -dir));
      return result;
    },
    skip(n) { list = list.slice(n); return result; },
    limit(n) { list = list.slice(0, n); return result; },
    select() { return result; },
    lean() { return Promise.resolve(list.map((doc) => doc.toObject())); },
    then(resolve, reject) { return Promise.resolve(list).then(resolve, reject); },
  };
  return result;
}

export function memoryModel(Model) {
  const store = [];

  Model.prototype.save = async function save() {
    await this.validate();
    if (!store.includes(this)) store.push(this);
    return this;
  };

  Model.prototype.deleteOne = async function deleteOne() {
    const index = store.indexOf(this);
    if (index >= 0) store.splice(index, 1);
    return { deletedCount: index >= 0 ? 1 : 0 };
  };

  Model.create = async (data) => new Model(data).save();
  Model.insertMany = async (list) => Promise.all(list.map((data) => new Model(data).save()));
  Model.find = (filter) => query(store.filter((doc) => matches(doc, filter)));
  // Single-document queries: awaitable, with the chain methods the code uses
  const one = (doc) => {
    const result = {
      select() { return result; },
      populate() { return result; },
      lean: async () => doc?.toObject() ?? null,
      then(resolve, reject) { return Promise.resolve(doc).then(resolve, reject); },
    };
    return result;
  };
  Model.findOne = (filter) => one(store.find((item) => matches(item, filter)) || null);
  Model.findById = (id) => one(store.find((item) => String(item._id) === String(id)) || null);
  Model.countDocuments = async (filter) => store.filter((doc) => matches(doc, filter)).length;
  Model.exists = async (filter) => (store.some((doc) => matches(doc, filter)) ? { _id: true } : null);
  Model.updateMany = async (filter, update) => {
    const docs = store.filter((doc) => matches(doc, filter));
    docs.forEach((doc) => doc.set(update.$set || update));
    return { matchedCount: docs.length, modifiedCount: docs.length };
  };
  Model.updateOne = async (filter, update, options = {}) => {
    const doc = store.find((item) => matches(item, filter));
    if (doc) { applyUpdate(doc, update); return { matchedCount: 1 }; }
    if (options.upsert) { await Model.create({ ...filter, ...(update.$set || update) }); return { matchedCount: 0, upsertedCount: 1 }; }
    return { matchedCount: 0 };
  };
  Model.deleteOne = async (filter) => {
    const index = store.findIndex((item) => matches(item, filter));
    if (index >= 0) store.splice(index, 1);
    return { deletedCount: index >= 0 ? 1 : 0 };
  };
  Model.findOneAndUpdate = async (filter, update) => {
    const doc = store.find((item) => matches(item, filter));
    if (!doc) return null;
    applyUpdate(doc, update);
    return doc;
  };

  Model.findByIdAndUpdate = async (id, update) => {
    const doc = store.find((item) => String(item._id) === String(id));
    if (!doc) return null;
    applyUpdate(doc, update);
    return doc;
  };

  return { store, reset: () => store.splice(0, store.length) };
}
