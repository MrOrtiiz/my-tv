"""Låtsad Home Assistant (WebSocket-API:t som tv/hass.js använder), för att prova Command Center Hemma i Chrome.

    python3 tools/hemma/mockhass.py 8124          # ws://localhost:8124/api/websocket, token "test"

auth_required → auth (token "test" godtas, annat ger auth_invalid) → get_states (ett påhittat hus) och
subscribe_events. Var 5:e sekund tänds eller släcks hallampan, så att man ser att rutorna uppdateras direkt.
call_service ändrar lampor, mediaspelare och dammsugaren (Paddans styrpanel, tv/hemstyr.js) och skickar state_changed;
conversation/process svarar som Assist (O.R.T.I.-fältet)."""
import asyncio, json, os, sys, random, time
import websockets

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8124


def st(eid, state, **attr):
    return {'entity_id': eid, 'state': state, 'attributes': attr, 'last_changed': '', 'last_updated': ''}


STATES = [
    st('person.yuri', 'home', friendly_name='Yuri', device_trackers=['device_tracker.yuri_iphone']), st('person.fru', 'home', friendly_name='Fru', device_trackers=['device_tracker.fru_iphone']),
    st('person.stina', 'not_home', friendly_name='Stina', device_trackers=['device_tracker.stina_iphone']),
    st('person.ha_mcp', 'unknown', friendly_name='HA-MCP', device_trackers=[]),   # tjänstekonto: visas inte under Hemma
    st('light.vardagsrum', 'on', friendly_name='Vardagsrum', brightness=204, supported_color_modes=['color_temp', 'hs'], color_mode='color_temp', color_temp_kelvin=2700),
    st('light.kok', 'on', friendly_name='Köket', brightness=255, supported_color_modes=['brightness'], color_mode='brightness'),
    st('light.hall', 'off', friendly_name='Hallen'), st('light.sovrum', 'off', friendly_name='Sovrummet'),
    st('light.stinas_rum', 'on', friendly_name='Stinas rum', brightness=64), st('light.altan', 'off', friendly_name='Altanen'),
    st('sensor.vardagsrum_temperatur', '21.4', friendly_name='Vardagsrum temperatur', device_class='temperature', unit_of_measurement='°C'),
    st('sensor.sovrum_temperatur', '19.2', friendly_name='Sovrummet', device_class='temperature', unit_of_measurement='°C'),
    st('sensor.stinas_rum_temperatur', '20.8', friendly_name='Stinas rum', device_class='temperature', unit_of_measurement='°C'),
    st('sensor.badrum_temperatur', '23.1', friendly_name='Badrummet', device_class='temperature', unit_of_measurement='°C'),
    st('sensor.forrad_temperatur', '8.5', friendly_name='Förrådet', device_class='temperature', unit_of_measurement='°C'),
    st('binary_sensor.balkongdorr', 'on', friendly_name='Balkongdörren', device_class='door'),
    st('binary_sensor.kokfonster', 'off', friendly_name='Köksfönstret', device_class='window'),
    st('lock.ytterdorr', 'locked', friendly_name='Ytterdörren'), st('lock.forrad', 'unlocked', friendly_name='Förrådet'),
    st('alarm_control_panel.hem', 'armed_home', friendly_name='Larm'),
    st('media_player.the_frame', 'playing', friendly_name='The Frame', media_title='Barcelona – Atlético Madrid', app_name='IPTV',
       device_class='tv', volume_level=0.18, is_volume_muted=False, source='IPTV', source_list=['TV', 'HDMI 1', 'Netflix', 'YouTube', 'IPTV', 'Free My TV']),
    st('remote.the_frame', 'on', friendly_name='The Frame'),
    st('media_player.kok_hogtalare', 'paused', friendly_name='Köket (högtalare)', media_title='Despacito', media_artist='Luis Fonsi'),
    st('vacuum.roborock', 'docked', friendly_name='Roborock', battery_level=100, fan_speed='balanced', fan_speed_list=['quiet', 'balanced', 'turbo', 'max']),
    st('cover.garageport', 'closed', friendly_name='Garageporten', device_class='garage'),
    st('weather.smhi_home', 'cloudy', friendly_name='Home', temperature=-1.6, wind_speed=10.8, attribution='Swedish weather institute (SMHI)'),
    st('calendar.familjen', 'off', friendly_name='Familjen'),
    st('calendar.arbete', 'off', friendly_name='Arbete'),
    st('script.hitta_telefon', 'off', friendly_name='Hitta telefon'),   # Hemma: ett tryck på en person (hemstyr.js)
]
BY_ID = {x['entity_id']: x for x in STATES}
LOG = []   # fjärrkontrollens kommandon (remote.send_command), syns i Assist-svaret 'logg' för testet


def service(m):
    """Ändrar tillståndet som Home Assistant skulle; ger de ändrade tillstånden."""
    d, svc, data = m.get('domain'), m.get('service'), dict(m.get('service_data') or {}, **(m.get('target') or {}))
    if d == 'script':
        LOG.append('%s:%s' % (svc, data.get('person')))   # hitta_telefon från Hemma, för testet
        return []
    if isinstance(data.get('entity_id'), list):   # flera lampor på en gång
        return [x for e in data['entity_id'] for x in service({'domain': d, 'service': svc, 'service_data': dict(data, entity_id=e)})]
    s = BY_ID.get(data.get('entity_id'))
    if not s:
        return []
    if d == 'light':
        on = {'toggle': s['state'] != 'on', 'turn_on': True, 'turn_off': False}.get(svc, s['state'] == 'on')
        s['state'] = 'on' if on else 'off'
        if 'brightness_pct' in data:
            s['attributes']['brightness'] = round(data['brightness_pct'] * 2.55)
        elif on and not s['attributes'].get('brightness'):
            s['attributes']['brightness'] = 255
    elif d == 'media_player':
        if svc == 'volume_mute':
            LOG.append('tyst %s %s' % (s['entity_id'].split('.')[1], bool(data.get('is_volume_muted'))))
        s['state'] = {'turn_on': 'idle', 'turn_off': 'off', 'media_play_pause': 'paused' if s['state'] == 'playing' else 'playing'}.get(svc, s['state'])
        a = s['attributes']
        if svc == 'volume_set':
            a['volume_level'] = data.get('volume_level', a.get('volume_level'))
        elif svc in ('volume_up', 'volume_down') and 'volume_level' in a:
            a['volume_level'] = round(min(1, max(0, a['volume_level'] + (0.02 if svc == 'volume_up' else -0.02))), 2)
        elif svc == 'volume_mute':
            a['is_volume_muted'] = bool(data.get('is_volume_muted'))
        elif svc == 'select_source':
            a['source'] = a['app_name'] = data.get('source')
    elif d == 'remote':
        LOG.append(data.get('command'))   # fjärrkontrollens knappar (O.R.T.I. Hem), för testet
    elif d == 'vacuum':
        s['state'] = {'start': 'cleaning', 'pause': 'idle', 'return_to_base': 'returning'}.get(svc, s['state'])
        if svc == 'set_fan_speed':
            s['attributes']['fan_speed'] = data.get('fan_speed')
    return [s]


CAST = ('media_player.kok_hogtalare', 'media_player.matsal', 'media_player.vardagsrum', 'media_player.alla')   # Google-högtalarna, och gruppen (mock/grupp)
RUM = {}      # områdena (config/area_registry/list): tomma tills mock/rum, så att testet av huset utan rum gäller som förut
EXTRA = os.environ.get('HASS_RUM', 'rum2,rum3').split(',')   # fler områden (de riktiga namnen står i privata tools/hem3d/test.py)
FELTEXT = ['Entity does not support this service']
FEL = set()   # tjänster som ska misslyckas (mock/fel)
NERE = [0]    # Home Assistant är borta till den tiden (mock/dog)


def rum_pa():
    """Rummen, två högtalare, två kameror och fler i familjen: det tools/hem3d/mer_test.py behöver."""
    if RUM:
        return
    RUM.update({'light.vardagsrum': 'vardagsrum', 'light.kok': 'kok', 'light.hall': 'hallen', 'light.sovrum': 'huvudsovrum', 'light.stinas_rum': 'sovrum', 'media_player.kok_hogtalare': 'kok',
                'media_player.matsal': 'matsal', 'media_player.the_frame': 'vardagsrum', 'vacuum.roborock': 'hallen', 'sensor.vardagsrum_temperatur': 'vardagsrum', 'sensor.sovrum_temperatur': 'huvudsovrum'})
    nya = [st('media_player.matsal', 'idle', friendly_name='Matsal', volume_level=0.3), st('camera.dorr', 'idle', friendly_name='Dörren'), st('camera.balkong', 'idle', friendly_name='Balkongen')]
    for n, lage in (('Anna', 'home'), ('Bo', 'home'), ('Cecilia', 'Skolan'), ('Birgitta', 'home')):
        nya.append(st('person.' + n.lower(), lage, friendly_name=n, device_trackers=['device_tracker.' + n.lower()], source='device_tracker.' + n.lower()))
    nya.append(st('sensor.anna_battery_level', '62', friendly_name='Anna batteri', device_class='battery'))
    for x in nya:
        STATES.append(x); BY_ID[x['entity_id']] = x


ENT = []      # subscribe_entities: (anslutning, id, domäner)
HAND = []     # anslutningarna och deras egna händelser (orti_ropa m.fl.)


async def handler(ws):
    if time.time() < NERE[0]:
        await ws.close(); return
    await ws.send(json.dumps({'type': 'auth_required', 'ha_version': '2026.11.0'}))
    m = json.loads(await ws.recv())
    if m.get('access_token') != 'test':
        await ws.send(json.dumps({'type': 'auth_invalid', 'message': 'Invalid access token'}))
        return
    await ws.send(json.dumps({'type': 'auth_ok', 'ha_version': '2026.11.0'}))
    sub = None; HAND.append((ws, eget := {}))

    async def flicker():
        hall = BY_ID['light.hall']   # efter namn, inte plats i listan
        while True:
            await asyncio.sleep(5)
            if sub is None:
                continue
            hall['state'] = 'off' if hall['state'] == 'on' else 'on'
            if hall['state'] == 'on':
                hall['attributes']['brightness'] = random.choice([80, 160, 255])
            await ws.send(json.dumps({'id': sub, 'type': 'event', 'event': {'event_type': 'state_changed',
                                      'data': {'entity_id': hall['entity_id'], 'old_state': None, 'new_state': hall}}}))
    task = asyncio.ensure_future(flicker())
    try:
        async for raw in ws:
            m = json.loads(raw)
            if m.get('type') == 'get_states':
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': STATES}))
            elif m.get('type') == 'subscribe_events':
                if m.get('event_type') == 'state_changed':   # panelen prenumererar även på orti_paminnelse
                    sub = m['id']
                else:
                    eget[m.get('event_type')] = m['id']
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': None}))
            elif m.get('type') == 'call_service' and m.get('return_response'):
                # Tjänster med svar (O.R.T.I. Hem: prognosen och kalendern)
                ids = (m.get('target') or {}).get('entity_id') or []
                ids = [ids] if isinstance(ids, str) else ids
                now = time.time()
                if m.get('domain') == 'weather':
                    resp = {i: {'forecast': [{'datetime': time.strftime('%Y-%m-%dT%H:00:00+00:00', time.gmtime(now + h * 3600)),
                                              'condition': ['cloudy', 'snowy', 'partlycloudy'][h % 3], 'temperature': -2 + h * 0.3} for h in range(12)]} for i in ids}
                else:
                    day = time.strftime('%Y-%m-%d', time.localtime(now + 86400))
                    resp = {i: {'events': [{'start': time.strftime('%Y-%m-%dT%H:%M:%S', time.localtime(now + 7200)),
                                            'end': time.strftime('%Y-%m-%dT%H:%M:%S', time.localtime(now + 10800)), 'summary': 'Fotbollsträning'},
                                           {'start': day, 'end': day, 'summary': 'Stinas utflykt'}]} for i in ids}
                    if 'calendar.arbete' in resp:
                        resp['calendar.arbete'] = {'events': [{'start': time.strftime('%Y-%m-%dT%H:%M:%S', time.localtime(now + 9000)),
                                                               'end': time.strftime('%Y-%m-%dT%H:%M:%S', time.localtime(now + 12600)), 'summary': 'Budgetmöte'},
                                                              {'start': day, 'end': day, 'summary': 'Trettondagsafton'}]}
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': {'context': {}, 'response': resp}}))
            elif m.get('type') == 'fire_event':
                LOG.append('event.%s %s' % (m['event_type'], json.dumps(m.get('event_data'), ensure_ascii=False)))
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': None}))
                for w, e in list(HAND):
                    if m['event_type'] in e:
                        await w.send(json.dumps({'id': e[m['event_type']], 'type': 'event', 'event': {'event_type': m['event_type'], 'data': m.get('event_data')}}))
            elif m.get('type') == 'media_source/resolve_media':
                LOG.append('resolve ' + m['media_content_id'])
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': {'url': '/api/tts_proxy/prov.mp3', 'mime_type': 'audio/mpeg'}}))
            elif m.get('type') == 'subscribe_entities':   # dörrklockan (tv/dorrklocka.js): bara valda domäner, kort form
                dom = (m.get('include') or {}).get('domains') or []
                ENT.append((ws, m['id'], dom))
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': None}))
                await ws.send(json.dumps({'id': m['id'], 'type': 'event', 'event': {'a': {x['entity_id']: {'s': x['state'], 'a': x['attributes'], 'lc': 0} for x in STATES if x['entity_id'].split('.')[0] in dom}}}))
            elif m.get('type') == 'auth/sign_path':
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': {'path': m['path'] + '?authSig=prov'}}))
            elif m.get('type') == 'camera/webrtc/get_client_config':
                LOG.append('webrtc ' + m['entity_id'])
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': False, 'error': {'code': 'webrtc_get_client_config_failed', 'message': 'no'}}))
            elif m.get('type') == 'mock/rum':
                rum_pa(); await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': None}))
            elif m.get('type') == 'mock/grupp':   # en högtalargrupp har gjorts i Google Home
                g = st('media_player.alla', 'off', friendly_name='Alla'); STATES.append(g); BY_ID[g['entity_id']] = g; RUM['media_player.alla'] = None
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': None}))
                await ws.send(json.dumps({'id': sub, 'type': 'event', 'event': {'event_type': 'state_changed', 'data': {'entity_id': g['entity_id'], 'old_state': None, 'new_state': g}}}))
            elif m.get('type') == 'mock/hogtalare':   # en tredje högtalare
                s = st('media_player.vardagsrum', 'idle', friendly_name='Vardagsrum', volume_level=0.3); STATES.append(s); BY_ID[s['entity_id']] = s; RUM[s['entity_id']] = 'vardagsrum'
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': None}))
                await ws.send(json.dumps({'id': sub, 'type': 'event', 'event': {'event_type': 'state_changed', 'data': {'entity_id': s['entity_id'], 'old_state': None, 'new_state': s}}}))
            elif m.get('type') == 'mock/satt':   # ett tillstånd för hand
                s = BY_ID.get(m['id_']) or st(m['id_'], ''); BY_ID[m['id_']] = s
                if s not in STATES:
                    STATES.append(s)
                s['state'] = m['state']; s['attributes'].update(m.get('attr') or {})
                for w, i, dom in list(ENT):
                    if s['entity_id'].split('.')[0] in dom:
                        try:
                            await w.send(json.dumps({'id': i, 'type': 'event', 'event': {'c': {s['entity_id']: {'+': {'s': s['state'], 'a': s['attributes'], 'lc': 0}}}}}))
                        except Exception:
                            ENT.remove((w, i, dom))
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': None}))
                await ws.send(json.dumps({'id': sub, 'type': 'event', 'event': {'event_type': 'state_changed', 'data': {'entity_id': s['entity_id'], 'old_state': None, 'new_state': s}}}))
            elif m.get('type') == 'config/device_registry/list' and 'media_player.alla' in BY_ID:
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': [{'id': 'dev-alla', 'model': 'Google Cast Group', 'name': 'Alla'}]}))
            elif m.get('type') == 'mock/logg':
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': [str(x) for x in LOG]}))
            elif m.get('type') == 'mock/fel':
                FEL.add(m['av']); FELTEXT[0] = m.get('text') or FELTEXT[0]; await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': None}))
            elif m.get('type') == 'mock/dog':
                NERE[0] = time.time() + 12; await ws.close(); return
            elif m.get('type') == 'config/area_registry/list' and RUM:
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': [{'area_id': a, 'name': {'kok': 'Kök'}.get(a, a.capitalize())} for a in ('vardagsrum', 'kok', 'matsal', 'hallen', 'huvudsovrum', 'sovrum', 'bad', *EXTRA, 'badrum', 'wc', 'balkong')]}))
            elif m.get('type') == 'config/entity_registry/list_for_display' and RUM:
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': {'entities': [{'ei': k, 'ai': v, 'di': 'dev-alla' if k == 'media_player.alla' else None, 'pl': 'samsungtv_smart' if k == 'media_player.the_frame' else 'cast' if k in CAST else 'prov'} for k, v in RUM.items()]}}))
            elif m.get('type') == 'call_service' and m.get('service') in FEL:
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': False, 'error': {'code': 'service_validation_error', 'message': FELTEXT[0]}}))
            elif m.get('type') == 'call_service' and (m.get('domain') == 'tts' or m.get('service') == 'clean_area'):
                LOG.append('%s.%s %s' % (m['domain'], m['service'], json.dumps([m.get('target'), m.get('service_data')], ensure_ascii=False)))
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': None}))
            elif m.get('type') == 'spotcast/playlists' and m.get('limit', 0) > 3:   # som Spotcast 6.6.12: färre listor än limit ger aldrig något svar
                LOG.append('spotcast evig slinga')
            elif m.get('type') == 'spotcast/playlists':
                LOG.append('listor')
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': {'total': 3, 'playlists': [{'uri': 'spotify:playlist:p%d' % i, 'name': n} for i, n in enumerate(('Fredagsmys', 'Middagsmusik', 'Barnens favoriter'))]}}))
            elif m.get('type') == 'call_service' and m.get('domain') == 'spotcast':   # Spotify på en enhet i taget
                LOG.append('spotcast.%s %s' % (m['service'], json.dumps(m.get('service_data'), ensure_ascii=False)))
                await asyncio.sleep(0.8)
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': None}))
                for k in CAST:
                    if k not in BY_ID:
                        continue
                    s = BY_ID[k]; pa = k in m['service_data']['media_player']['entity_id']
                    if not pa and s['state'] != 'playing':
                        continue
                    s['state'] = 'playing' if pa else 'off'
                    s['attributes'].update({'app_name': 'Spotify', 'media_title': 'I Fall In Love Too Easily', 'media_artist': 'Chet Baker'} if pa else {'app_name': None, 'media_title': None, 'media_artist': None})
                    if sub is not None:
                        await ws.send(json.dumps({'id': sub, 'type': 'event', 'event': {'event_type': 'state_changed', 'data': {'entity_id': k, 'old_state': None, 'new_state': s}}}))
            elif m.get('type') == 'call_service':
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': None}))
                for s in service(m):
                    if sub is not None:
                        await ws.send(json.dumps({'id': sub, 'type': 'event', 'event': {'event_type': 'state_changed',
                                                  'data': {'entity_id': s['entity_id'], 'old_state': None, 'new_state': s}}}))
            elif m.get('type') == 'conversation/process' and m.get('text') == 'logg':
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': {
                    'conversation_id': 'samtal-1', 'response': {'speech': {'plain': {'speech': ','.join(str(x) for x in LOG)}}}}}))
            elif m.get('type') == 'conversation/process':
                await ws.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': {
                    'conversation_id': m.get('conversation_id') or 'samtal-1',
                    'response': {'speech': {'plain': {'speech': 'Okej! (låtsas-Assist fick: %s)' % m.get('text')}}}}}))
            else:
                await ws.send(json.dumps({'id': m.get('id'), 'type': 'result', 'success': True, 'result': None}))
    finally:
        task.cancel(); HAND[:] = [x for x in HAND if x[0] is not ws]


async def main():
    async with websockets.serve(handler, 'localhost', PORT):
        print('låtsad Home Assistant på ws://localhost:%d/api/websocket' % PORT, flush=True)
        await asyncio.Future()

asyncio.run(main())
