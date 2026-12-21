package android.content;
import java.util.HashMap;
import java.util.Map;
public class Context {
    private final Map<String,SharedPreferences> prefs = new HashMap<>();
    public SharedPreferences getSharedPreferences(String key, int mode) {
        return prefs.computeIfAbsent(key, k -> new InMemoryPrefs());
    }
    private static final class InMemoryPrefs implements SharedPreferences {
        private final Map<String,String> entries = new HashMap<>();
        public String getString(String k, String def) { return entries.getOrDefault(k,def); }
        public Map<String,?> getAll() { return entries; }
        public Editor edit() { return new Ed(); }
        final class Ed implements Editor {
            private final Map<String,String> pending = new HashMap<>();
            private final java.util.Set<String> removed = new java.util.HashSet<>();
            private boolean clear;
            public Editor putString(String k,String v) { pending.put(k,v); removed.remove(k);return this; }
            public Editor remove(String k) { removed.add(k); pending.remove(k);return this; }
            public Editor clear() { clear = true; return this; }
            public void apply() {
                if (clear) entries.clear();
                for(String k:removed) entries.remove(k);
                entries.putAll(pending);
            }
            public boolean commit() { apply(); return true; }
        }
    }
}
