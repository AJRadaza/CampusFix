"""Build an editable diagrams.net ERD directly from database/schema.sql.

Uses only the Python standard library. No database connection or row data is needed.
Run: python3 scripts/build-erd.py
"""

from __future__ import annotations

import heapq
import re
from pathlib import Path
from xml.etree import ElementTree as ET


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs' / 'diagrams'
WIDTH, HEIGHT = 2700, 1820
TABLE_W, TITLE_H, COL_H, ROW_H = 420, 38, 26, 26
POSITIONS = {
    'roles': (540, 180),
    'categories': (1100, 180),
    'locations': (1630, 180),
    'equipment': (2150, 180),
    'users': (540, 520),
    'sessions': (50, 530),
    'password_resets': (50, 860),
    'reports': (1160, 630),
    'status_history': (2150, 680),
    'audit_logs': (540, 1110),
    'notifications': (1680, 1230),
    'report_photos': (1160, 1270),
}
COLORS = {
    'roles': '#64748b',
    'users': '#466985',
    'categories': '#9a702a',
    'locations': '#796295',
    'equipment': '#71834c',
    'reports': '#275d49',
}


def split_sql(body):
    """Split declarations on commas outside quoted strings and parentheses."""
    result, start, depth, quoted, escaped = [], 0, 0, False, False
    for i, char in enumerate(body):
        if escaped:
            escaped = False
            continue
        if quoted and char == '\\':
            escaped = True
        elif char == "'":
            quoted = not quoted
        elif not quoted:
            if char == '(':
                depth += 1
            elif char == ')':
                depth -= 1
            elif char == ',' and depth == 0:
                result.append(body[start:i].strip())
                start = i + 1
    result.append(body[start:].strip())
    return result


def parse_schema():
    sql = (ROOT / 'database' / 'schema.sql').read_text()
    tables, foreign_keys = {}, []
    for name, body in re.findall(
        r'CREATE TABLE IF NOT EXISTS (\w+)\s*\((.*?)\n\);', sql, re.S
    ):
        fields, composite = [], []
        for declaration in split_sql(body):
            fk = re.fullmatch(
                r'FOREIGN KEY\s*\((\w+)\)\s+REFERENCES\s+(\w+)\((\w+)\)',
                declaration, re.I,
            )
            if fk:
                field, parent, parent_field = fk.groups()
                foreign_keys.append((name, field, parent, parent_field))
                continue
            unique = re.fullmatch(r'UNIQUE KEY\s+(\w+)\(([^)]+)\)', declaration, re.I)
            if unique:
                composite.append((unique[1], unique[2].split(',')))
                continue
            if declaration.startswith('INDEX '):
                continue
            match = re.match(r'(\w+)\s+(ENUM\(.*?\)|\w+(?:\(\d+\))?)(.*)$', declaration, re.S)
            if not match:
                raise ValueError(f'Unsupported declaration in {name}: {declaration}')
            field, datatype, constraints = match.groups()
            primary = 'PRIMARY KEY' in constraints
            fields.append({
                'name': field, 'type': datatype,
                'nullable': not primary and 'NOT NULL' not in constraints,
                'pk': primary, 'uq': 'UNIQUE' in constraints,
                'ai': 'AUTO_INCREMENT' in constraints,
                'constraints': constraints.strip(), 'fk': False, 'composite': [],
            })
        for unique_name, members in composite:
            for field in fields:
                if field['name'] in members:
                    field['composite'].append(unique_name)
        tables[name] = fields
    for child, field_name, parent, parent_field in foreign_keys:
        field = next(f for f in tables[child] if f['name'] == field_name)
        field['fk'] = True
        assert any(f['name'] == parent_field and f['pk'] for f in tables[parent])
    assert set(tables) == set(POSITIONS), 'Update the layout when schema tables change.'
    assert len(tables) == 12
    assert sum(map(len, tables.values())) == 70
    assert len(foreign_keys) == 17
    return tables, foreign_keys


TABLES, FOREIGN_KEYS = parse_schema()
BOXES = {
    name: (x, y, TABLE_W, TITLE_H + COL_H + ROW_H * len(TABLES[name]))
    for name, (x, y) in POSITIONS.items()
}
ROUTED_SEGMENTS = []


def row_center(table, field):
    return POSITIONS[table][1] + TITLE_H + COL_H + ROW_H * (
        next(i for i, f in enumerate(TABLES[table]) if f['name'] == field) + 0.5
    )


def open_segment(a, b):
    """Keep connector paths out of every table, with a small breathing margin."""
    for x, y, w, h in BOXES.values():
        left, right, top, bottom = x - 12, x + w + 12, y - 12, y + h + 12
        if a[0] == b[0]:
            if left < a[0] < right and max(min(a[1], b[1]), top) < min(max(a[1], b[1]), bottom):
                return False
        elif top < a[1] < bottom and max(min(a[0], b[0]), left) < min(max(a[0], b[0]), right):
            return False
    return True


def congestion(a, b):
    penalty = 0
    for c, d in ROUTED_SEGMENTS:
        if a[0] == b[0] == c[0] == d[0]:
            overlap = min(max(a[1], b[1]), max(c[1], d[1])) - max(min(a[1], b[1]), min(c[1], d[1]))
            penalty += max(0, overlap) * 1.8
        elif a[1] == b[1] == c[1] == d[1]:
            overlap = min(max(a[0], b[0]), max(c[0], d[0])) - max(min(a[0], b[0]), min(c[0], d[0]))
            penalty += max(0, overlap) * 1.8
        elif a[0] == b[0] and c[1] == d[1]:
            if min(c[0], d[0]) < a[0] < max(c[0], d[0]) and min(a[1], b[1]) < c[1] < max(a[1], b[1]):
                penalty += 55
        elif a[1] == b[1] and c[0] == d[0]:
            if min(a[0], b[0]) < c[0] < max(a[0], b[0]) and min(c[1], d[1]) < a[1] < max(c[1], d[1]):
                penalty += 55
    return penalty


def route(start, end):
    xs = {20, WIDTH - 20, start[0], end[0]}
    ys = {140, 1490, start[1], end[1]}
    for x, y, w, h in BOXES.values():
        xs.update([x - 24, x - 44, x + w + 24, x + w + 44])
        ys.update([y - 24, y - 44, y + h + 24, y + h + 44])
    xs, ys = sorted(xs), sorted(ys)
    source, target = (xs.index(start[0]), ys.index(start[1])), (xs.index(end[0]), ys.index(end[1]))
    first = (*source, 0)
    queue, distances, previous = [(0, first)], {first: 0}, {}
    while queue:
        cost, state = heapq.heappop(queue)
        if cost != distances.get(state):
            continue
        i, j, direction = state
        if (i, j) == target:
            path = []
            while True:
                path.append((xs[state[0]], ys[state[1]]))
                if state == first:
                    break
                state = previous[state]
            path.reverse()
            simplified = []
            for point in path:
                if len(simplified) > 1 and (
                    simplified[-2][0] == simplified[-1][0] == point[0]
                    or simplified[-2][1] == simplified[-1][1] == point[1]
                ):
                    simplified.pop()
                simplified.append(point)
            return simplified
        for ni, nj, nd in [(i - 1, j, 1), (i + 1, j, 1), (i, j - 1, 2), (i, j + 1, 2)]:
            if not (0 <= ni < len(xs) and 0 <= nj < len(ys)):
                continue
            a, b = (xs[i], ys[j]), (xs[ni], ys[nj])
            if not open_segment(a, b):
                continue
            next_cost = cost + abs(a[0] - b[0]) + abs(a[1] - b[1])
            next_cost += (30 if direction not in (0, nd) else 0) + congestion(a, b)
            nxt = (ni, nj, nd)
            if next_cost < distances.get(nxt, float('inf')):
                distances[nxt], previous[nxt] = next_cost, state
                heapq.heappush(queue, (next_cost, nxt))
    raise RuntimeError(f'No route found: {start} -> {end}')


document = ET.Element('mxfile', host='app.diagrams.net', type='device', compressed='false')
diagram = ET.SubElement(document, 'diagram', id='campusfix-physical-erd', name='CampusFix ERD')
model = ET.SubElement(diagram, 'mxGraphModel', dx='1600', dy='1100', grid='1', gridSize='10',
                      guides='1', tooltips='1', connect='1', arrows='1', fold='1', page='1',
                      pageScale='1', pageWidth=str(WIDTH), pageHeight=str(HEIGHT), math='0', shadow='0')
graph = ET.SubElement(model, 'root')
ET.SubElement(graph, 'mxCell', id='0')
ET.SubElement(graph, 'mxCell', id='1', parent='0')


def cell(identifier, value, x, y, w, h, style, parent='1'):
    node = ET.SubElement(graph, 'mxCell', id=identifier, value=value, style=style, vertex='1', parent=parent)
    ET.SubElement(node, 'mxGeometry', x=str(x), y=str(y), width=str(w), height=str(h), **{'as': 'geometry'})
    return node


def text(identifier, value, x, y, w, h, size=13, color='#263e35', bold=False, parent='1', align='left'):
    return cell(identifier, value, x, y, w, h,
                f'text;html=0;strokeColor=none;fillColor=none;align={align};verticalAlign=middle;'
                f'whiteSpace=wrap;rounded=0;fontFamily=Arial;fontSize={size};fontColor={color};'
                f'fontStyle={1 if bold else 0};spacingLeft=8;', parent)


text('title', 'CampusFix | Entity Relationship Diagram', 50, 35, 2350, 55, 30, '#275d49', True)
text('subtitle', 'Physical MySQL model  |  12 tables  ·  70 columns  ·  17 foreign keys', 50, 90, 2350, 32, 17)
text('source', 'Source: database/schema.sql  |  Generated from schema definitions; no account or report data', 50, 123, 2350, 25, 12, '#60736a')

for name, fields in TABLES.items():
    x, y, w, h = BOXES[name]
    color = COLORS.get(name, '#527466')
    cell('table-' + name, '', x, y, w, h,
         'rounded=0;html=0;fillColor=#ffffff;strokeColor=#9db0a4;strokeWidth=1.5;container=1;collapsible=0;recursiveResize=0;')
    cell('header-' + name, name, 0, 0, w, TITLE_H,
         f'rounded=0;html=0;fillColor={color};strokeColor={color};fontColor=#ffffff;fontFamily=Arial;'
         'fontSize=17;fontStyle=1;align=left;spacingLeft=12;', 'table-' + name)
    cell('columns-' + name, '', 0, TITLE_H, w, COL_H,
         'fillColor=#edf2eb;strokeColor=none;', 'table-' + name)
    for suffix, label, cx, cw in [('key', 'KEY', 4, 66), ('field', 'COLUMN', 74, 167), ('type', 'TYPE', 245, 125), ('null', 'NULL', 373, 45)]:
        text('col-' + name + '-' + suffix, label, cx, TITLE_H, cw, COL_H, 10, '#63736b', True, 'table-' + name)
    for i, field in enumerate(fields):
        rid = f"field-{name}-{field['name']}"
        cy = TITLE_H + COL_H + i * ROW_H
        row = cell(rid, '', 0, cy, w, ROW_H,
                   f"fillColor={'#f4f8f1' if field['pk'] else '#ffffff' if i % 2 == 0 else '#fafbf8'};"
                   'strokeColor=#e0e7df;strokeWidth=0.5;container=1;collapsible=0;', 'table-' + name)
        row.set('tooltip', f"{name}.{field['name']} {field['type']} {field['constraints']}".strip())
        keys = [flag for flag, present in [('PK', field['pk']), ('FK', field['fk']), ('UQ', field['uq'] or bool(field['composite']))] if present]
        text(rid + '-key', '/'.join(keys), 4, 0, 70, ROW_H, 10, color, True, rid)
        text(rid + '-name', field['name'], 74, 0, 170, ROW_H, 13, '#243c32', field['pk'] or field['fk'], rid)
        datatype = 'ENUM [E' + str({'condition_label': 1, 'priority': 2, 'status': 3}[field['name']]) + ']' if field['type'].startswith('ENUM(') else field['type']
        text(rid + '-type', datatype, 245, 0, 125, ROW_H, 12, '#53675d', False, rid)
        text(rid + '-null', 'YES' if field['nullable'] else 'NO', 373, 0, 45, ROW_H, 10, '#63736b', False, rid)

for child, field_name, parent, parent_field in sorted(FOREIGN_KEYS, key=lambda fk: abs(POSITIONS[fk[0]][0] - POSITIONS[fk[2]][0]) + abs(POSITIONS[fk[0]][1] - POSITIONS[fk[2]][1])):
    field = next(f for f in TABLES[child] if f['name'] == field_name)
    px, py, pw, ph = BOXES[parent]
    cx, cy, cw, ch = BOXES[child]
    parent_side, child_side = (1, 0) if cx > px else (0, 1) if cx < px else (1, 1)
    a = (px + pw if parent_side else px, row_center(parent, parent_field))
    b = (cx + cw if child_side else cx, row_center(child, field_name))
    start = (a[0] + (24 if parent_side else -24), a[1])
    end = (b[0] + (24 if child_side else -24), b[1])
    path = [a, *route(start, end), b]
    ROUTED_SEGMENTS.extend(zip(path, path[1:]))
    parent_marker = 'ERzeroToOne' if field['nullable'] else 'ERmandOne'
    child_marker = 'ERzeroToOne' if field['pk'] or field['uq'] else 'ERzeroToMany'
    edge = ET.SubElement(graph, 'mxCell', id=f'fk-{child}-{field_name}', value='',
                         style=f'edgeStyle=none;rounded=0;html=0;startArrow={parent_marker};endArrow={child_marker};'
                         f'startFill=0;endFill=0;startSize=15;endSize=15;strokeWidth=1.8;strokeColor={COLORS.get(parent, "#527466")};'
                         f'exitX={parent_side};exitY=0.5;exitPerimeter=0;entryX={child_side};entryY=0.5;entryPerimeter=0;'
                         'jumpStyle=arc;jumpSize=7;', edge='1', parent='1',
                         source=f'field-{parent}-{parent_field}', target=f'field-{child}-{field_name}')
    edge.set('tooltip', f'{parent}.{parent_field} -> {child}.{field_name}')
    geometry = ET.SubElement(edge, 'mxGeometry', relative='1', **{'as': 'geometry'})
    points = ET.SubElement(geometry, 'Array', **{'as': 'points'})
    for point in path[1:-1]:
        ET.SubElement(points, 'mxPoint', x=str(point[0]), y=str(point[1]))

cell('legend-panel', '', 50, 1540, 2520, 225, 'fillColor=#f2f6ed;strokeColor=#c4d2bd;rounded=0;')
text('legend-title', 'READING THE MODEL', 70, 1550, 2400, 30, 16, '#275d49', True)
text('legend-keys', 'PK = primary key   |   FK = foreign key   |   UQ = unique   |   NULL indicates whether a value may be absent', 70, 1587, 2400, 25, 13)
text('legend-relationships', 'Crow’s-foot endpoints: || = exactly one; o| = zero or one; o< = zero or many. Each line connects the actual referenced column to its foreign-key column.', 70, 1617, 2400, 27, 13)
text('legend-special', 'locations.building + locations.room are unique together (not separately). status_history.event_order is UNIQUE AUTO_INCREMENT. report_photos.report_id is both PK and FK: at most one photo per report.', 70, 1647, 2400, 30, 13)
text('enum-1', "E1 equipment.condition_label: 'Operational', 'Needs attention', 'Out of service'", 70, 1682, 2400, 23, 12)
text('enum-2', "E2 reports.priority: 'Low', 'Normal', 'High'", 70, 1706, 2400, 23, 12)
text('enum-3', "E3 reports.status: 'Submitted', 'Under Review', 'Needs Information', 'Assigned', 'In Progress', 'Resolved', 'Closed', 'Rejected', 'Cancelled'", 70, 1730, 2400, 23, 12)

OUT.mkdir(parents=True, exist_ok=True)
ET.indent(document, space='  ')
target = OUT / 'CampusFix-ERD.drawio'
ET.ElementTree(document).write(target, encoding='utf-8', xml_declaration=True)

# Verify the serialized import file, independently of the in-memory graph.
saved = ET.parse(target)
cells = saved.findall('.//mxCell')
ids = [c.attrib['id'] for c in cells]
assert len(ids) == len(set(ids)), 'Duplicate diagram cell IDs.'
assert len([c for c in cells if c.attrib['id'].startswith('table-')]) == len(TABLES)
assert len([c for c in cells if c.attrib['id'].startswith('fk-')]) == len(FOREIGN_KEYS)
for child, column, parent, parent_column in FOREIGN_KEYS:
    relation = next(c for c in cells if c.attrib['id'] == f'fk-{child}-{column}')
    assert relation.attrib['source'] == f'field-{parent}-{parent_column}'
    assert relation.attrib['target'] == f'field-{child}-{column}'
assert all(c.attrib['source'] in ids and c.attrib['target'] in ids for c in cells if c.attrib.get('edge') == '1')
assert sum(1 for c in cells if c.attrib.get('tooltip', '').startswith(tuple(n + '.' for n in TABLES)) and c.attrib.get('vertex') == '1') == 70
print(f'Created {target.relative_to(ROOT)}: 12 tables, 70 columns, 17 verified foreign-key connectors.')
