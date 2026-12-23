'use strict';

// Shared by Electron and the offline preview. Inputs remain unchanged until persistence succeeds.
(function () {
  const doiOf = value => String(value || '').trim().toLowerCase()
    .replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi\s*:\s*)/, '').trim();
  const titleOf = value => String(value || '').trim().toLowerCase().normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, '');
  const unique = values => [...new Set(values.filter(Boolean))];
  const sameSet = (a, b) => {
    const keys = new Set(a || []);
    return keys.size === b.length && b.every(key => keys.has(key));
  };

  function treeFor(local, collections, userName, id, now) {
    const rows = local.slice(), byKey = new Map(), ids = new Map();
    const incoming = new Map();
    let changed = 0;
    local.forEach((row, index) => {
      if (row.source === 'zotero' && row.zoteroKey && !byKey.has(row.zoteroKey)) byKey.set(row.zoteroKey, index);
    });
    incoming.set('ROOT', { name: `${userName} 的 Zotero 同步` });
    for (const c of collections) if (c?.key && c.key !== 'ROOT') incoming.set(c.key, c);
    for (const [key] of incoming) ids.set(key, rows[byKey.get(key)]?.id || id());
    for (const [key, item] of incoming) {
      let parentId = key === 'ROOT' ? null : ids.get(item.parentKey) || ids.get('ROOT');
      if (parentId === ids.get(key)) parentId = ids.get('ROOT');
      const index = byKey.get(key), current = rows[index];
      if (!current) {
        rows.push({ id: ids.get(key), createdAt: now, name: item.name, parentId,
          order: 0, source: 'zotero', zoteroKey: key, readOnly: true });
        changed++;
      } else if (current.parentId !== parentId || current.name !== item.name) {
        rows[index] = { ...current, name: item.name, parentId, updatedAt: now };
        changed++;
      }
    }
    return { rows, ids, changed };
  }

  function planZotero(local, folders, input, id, now = new Date().toISOString()) {
    if (!Array.isArray(input.items) || !Array.isArray(input.collections || [])) throw new Error('Zotero 返回的文献或分类列表不完整');
    const tree = treeFor(folders, input.collections || [], input.userName || '我', id, now);
    const rows = local.slice(), byKey = new Map(), byDoi = new Map(), byTitle = new Map(), touched = new Set();
    function remember(row, index) {
      if (row.zoteroKey && !byKey.has(row.zoteroKey)) byKey.set(row.zoteroKey, index);
      const doi = doiOf(row.doi), title = titleOf(row.title);
      if (doi && !byDoi.has(doi)) byDoi.set(doi, index);
      if (title && title !== '未命名zotero条目') {
        // Ambiguous titles must never choose a local document arbitrarily.
        byTitle.set(title, byTitle.has(title) && byTitle.get(title) !== index ? -1 : index);
      }
    }
    local.forEach(remember);
    const groups = new Map(), linkedFolders = new Set(tree.rows.filter(c => c.source === 'zotero').map(c => c.id));
    for (const remote of input.items) {
      if (!remote || !remote.zoteroKey && !remote.doi && !remote.title) throw new Error('Zotero 返回了缺少标识的文献，未写入本次同步');
      const key = remote.zoteroKey, doi = doiOf(remote.doi);
      const index = byKey.get(key) ?? byDoi.get(doi);
      const group = index !== undefined ? 'local:' + index : doi ? 'doi:' + doi : key ? 'key:' + key : 'title:' + titleOf(remote.title);
      const prev = groups.get(group);
      if (!prev) { groups.set(group, remote); continue; }
      const boundKey = rows[index]?.zoteroKey;
      const preferred = (boundKey && boundKey === key && prev.zoteroKey !== key) ||
        (key === prev.zoteroKey && Number(remote.zoteroVersion) > Number(prev.zoteroVersion));
      groups.set(group, { ...(preferred ? remote : prev),
        zoteroCollectionKeys: unique([...(prev.zoteroCollectionKeys || []), ...(remote.zoteroCollectionKeys || [])]),
        collections: unique([...(prev.collections || []), ...(remote.collections || [])]) });
    }
    let imported = 0, updated = 0;
    for (const remote of groups.values()) {
      const key = remote.zoteroKey, doi = doiOf(remote.doi), title = titleOf(remote.title);
      let index = key ? byKey.get(key) : undefined;
      if (index === undefined && doi) {
        const candidate = byDoi.get(doi);
        if (candidate !== undefined && doiOf(rows[candidate].doi) === doi) index = candidate;
      }
      if (index === undefined && title) {
        const candidate = byTitle.get(title), row = rows[candidate];
        if (row && titleOf(row.title) === title && !(doi && row.doi && doiOf(row.doi) !== doi)
            && !(key && row.zoteroKey && key !== row.zoteroKey)
            && !(row.year && remote.year && String(row.year) !== String(remote.year))) index = candidate;
      }
      const old = rows[index];
      const keys = unique(remote.zoteroCollectionKeys || []);
      const manualIds = (old?.collectionIds || []).filter(folder => !linkedFolders.has(folder));
      const collectionIds = unique([...manualIds, ...keys.map(k => tree.ids.get(k))]);
      const names = unique(remote.collections || []);
      if (old && ((key && old.zoteroKey && old.zoteroKey !== key) || touched.has(index))) {
        // Repeated DOI/key in the same import: keep the stable identity and both memberships.
        const merged = unique([...(old.collectionIds || []), ...collectionIds]);
        if (!sameSet(old.collectionIds, merged)) {
          rows[index] = { ...old, collectionIds: merged, updatedAt: now,
            zoteroCollectionKeys: unique([...(old.zoteroCollectionKeys || []), ...keys]),
            zoteroCollections: unique([...(old.zoteroCollections || []), ...names]) };
          if (!touched.has(index)) updated++;
          touched.add(index);
        }
        continue;
      }
      if (old && old.zoteroKey === key && old.zoteroVersion != null &&
          (Number(old.zoteroVersion) > Number(remote.zoteroVersion) ||
          (old.zoteroVersion === remote.zoteroVersion && sameSet(old.collectionIds, collectionIds)))) continue;
      const payload = {
        title: remote.title || old?.title || '未命名 Zotero 条目',
        authors: remote.authors || '', venue: remote.venue || '', year: remote.year || '',
        doi: remote.doi || old?.doi || '', abstract: remote.abstract || '', tags: (remote.tags || []).join(', '),
        zoteroKey: key, zoteroVersion: remote.zoteroVersion,
        zoteroCollections: names, zoteroCollectionKeys: keys, collectionIds,
        source: 'zotero', zoteroReadOnly: true
      };
      if (old) {
        rows[index] = { ...old, ...payload, updatedAt: now };
        updated++;
      } else {
        index = rows.length;
        rows.push({ id: id(), createdAt: now, ...payload, summary: null });
        imported++;
      }
      remember(rows[index], index);
      touched.add(index);
    }
    return { rows, folders: tree.rows, foldersChanged: tree.changed,
      counts: { imported, updated, skipped: input.items.length - imported - updated } };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = planZotero;
  else window.planZotero = planZotero;
})();
