/* Python-обвязка: print/input/File и сохранение общих переменных */
export const PRELUDE=String.raw`
def _qolk(_payload):
    import json, sys, io
    p = json.loads(_payload)
    out = []

    class File:
        def __init__(self, id, name, size, mime):
            self.id = id
            self.name = name
            self.size = size
            self.mime = mime
        def __str__(self):
            return self.name
        __repr__ = __str__

    def dec(v):
        if isinstance(v, list):
            return [dec(x) for x in v]
        if isinstance(v, dict):
            k = v['$']
            if k == 'f':
                return File(v['id'], v['name'], v['size'], v['mime'])
            if k == 't':
                return tuple(dec(x) for x in v['v'])
            if k == 's':
                return set(dec(x) for x in v['v'])
            return dict((dec(a), dec(b)) for a, b in v['v'])
        return v

    def enc(v, d=0):
        if d > 20:
            raise TypeError('deep')
        if v is None or isinstance(v, (bool, int, float, str)):
            return v
        if isinstance(v, File):
            return {'$': 'f', 'id': v.id, 'name': v.name, 'size': v.size, 'mime': v.mime}
        if isinstance(v, list):
            return [enc(x, d + 1) for x in v]
        if isinstance(v, tuple):
            return {'$': 't', 'v': [enc(x, d + 1) for x in v]}
        if isinstance(v, set):
            return {'$': 's', 'v': [enc(x, d + 1) for x in v]}
        if isinstance(v, dict):
            return {'$': 'd', 'v': [[enc(a, d + 1), enc(b, d + 1)] for a, b in v.items()]}
        raise TypeError('type')

    def buttons(b):
        if b is None:
            return []
        if isinstance(b, tuple) and b and all(isinstance(x, (tuple, list)) for x in b):
            b = list(b)
        if not isinstance(b, list):
            b = [b]
        r = []
        for x in b:
            if isinstance(x, (tuple, list)) and len(x) == 2:
                r.append([str(x[0]), str(x[1])])
            else:
                r.append([str(x), str(x)])
        return r

    def _print(*args, sep=' ', end='', button=None, file=None, flush=False):
        if len(out) >= 30:
            raise RuntimeError('слишком много print за одну команду (максимум 30)')
        files = [a for a in args if isinstance(a, File)]
        text = sep.join(str(a) for a in args if not isinstance(a, File)) + end
        btn = buttons(button)
        if not files:
            out.append({'text': text[:4000], 'buttons': btn})
        for i, f in enumerate(files):
            last = i == len(files) - 1
            out.append({'file': f.id, 'name': f.name, 'mime': f.mime,
                        'text': text[:1000] if i == 0 else '', 'buttons': btn if last else []})

    args = p['args']

    def _input(prompt=None):
        return args

    g = {'__name__': '__main__'}
    for name, raw in p['vars'].items():
        g[name] = dec(json.loads(raw))
    base = {'print': _print, 'input': _input, 'File': File,
            'user_id': p['user_id'], 'user_name': p['user_name']}
    g.update(base)

    error = None
    try:
        exec(compile(p['code'], 'команда', 'exec'), g)
    except SystemExit:
        pass
    except BaseException as e:
        s = io.StringIO()
        sys.print_exception(e, s)
        lines = [l for l in s.getvalue().split('\n') if l and '<stdin>' not in l]
        error = '\n'.join(lines)[-1500:]

    saved = {}
    skipped = []
    for name, v in g.items():
        if name.startswith('__') or (name in base and v is base[name]) or name in ('user_id', 'user_name'):
            continue
        if callable(v) or type(v).__name__ == 'module':
            continue
        try:
            raw = json.dumps(enc(v))
            if len(raw) > 100000:
                raise ValueError('big')
            saved[name] = raw
        except Exception:
            skipped.append(name)
    return json.dumps({'out': out, 'vars': saved, 'skipped': skipped, 'error': error})

_result = _qolk(_payload)
`;
