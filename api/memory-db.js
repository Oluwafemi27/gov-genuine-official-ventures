// In-memory stand-in for Cosmos DB, used by tests and local demos.
module.exports = function memoryDb() {
  const docs = new Map(), copy = (x) => x && JSON.parse(JSON.stringify(x));
  const put = (d) => { docs.set(d.id, { ...copy(d), _etag: String(Math.random()) }); };
  return {
    docs,
    async get(id) { return copy(docs.get(id)) || null; },
    async create(d) { if (docs.has(d.id)) throw Object.assign(new Error('exists'), { code: 409 }); put(d); },
    async replace(d) { if (docs.get(d.id)?._etag !== d._etag) throw Object.assign(new Error('stale'), { code: 412 }); put(d); d._etag = docs.get(d.id)._etag; },
    async upsert(d) { put(d); },
    async remove(id) { docs.delete(id); },
    async find(where) { return copy([...docs.values()].filter((d) => Object.entries(where).every(([k, v]) => d[k] === v))); },
    async findByTeacher(uid) { return copy([...docs.values()].filter((d) => d.type === 'school' && (d.state.team || []).some((m) => m.entraUserId === uid))); },
  };
};
