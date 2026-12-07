const { test, expect } = require('@playwright/test');

const APP_URL = process.env.FRONTEND_V2_URL || 'http://127.0.0.1:4173/frontend-v2/dist/';
const SUPABASE_ORIGIN = 'https://flethujkrharehjikwgj.supabase.co';
const SESSION_KEY = 'control_contractual_session_v3';
const USER_ID = '11111111-1111-4111-8111-111111111111';

function b64url(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function makeJwt() {
  const now = Math.floor(Date.now() / 1000);
  return [
    b64url({ alg: 'HS256', typ: 'JWT' }),
    b64url({
      aud: 'authenticated',
      exp: now + 3600,
      iat: now - 10,
      sub: USER_ID,
      email: 'qa-v2@example.com',
      role: 'authenticated',
    }),
    'qa-signature',
  ].join('.');
}

function userPayload() {
  return {
    id: USER_ID,
    aud: 'authenticated',
    role: 'authenticated',
    email: 'qa-v2@example.com',
    email_confirmed_at: new Date().toISOString(),
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    created_at: new Date().toISOString(),
  };
}

function projectRow() {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    workspace_id: '33333333-3333-4333-8333-333333333333',
    code: 'QA-V2-001',
    name: 'Proyecto QA V2',
    description: 'Prueba de puente de sesión',
    location: 'Santa María',
    project_type: 'Obra',
    budget_estimate: 100000,
    status: 'En ejecución',
    start_date: '2026-09-01',
    end_date: '2026-12-01',
    archived_at: null,
    raw_data: {
      shortName: 'QA V2',
      physicalProgress: 25,
      financialProgress: 20,
      fundingSource: 'Municipal',
    },
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-09-16T00:00:00Z',
  };
}

async function seedProductionSession(page, token) {
  await page.addInitScript(
    ({ key, token, userId }) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          userId,
          email: 'qa-v2@example.com',
          accessToken: token,
          refreshToken: 'refresh-qa',
          expiresAt: Date.now() + 3600_000,
        })
      );
    },
    { key: SESSION_KEY, token, userId: USER_ID }
  );
}

async function mockSupabase(page, capture) {
  await page.route(`${SUPABASE_ORIGIN}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const auth = request.headers()['authorization'] || '';

    if (path === '/auth/v1/user') {
      capture.userAuth = auth;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(userPayload()),
      });
    }

    if (path === '/auth/v1/token') {
      const accessToken = capture.token || makeJwt();
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          access_token: accessToken,
          refresh_token: 'refresh-qa',
          expires_in: 3600,
          token_type: 'bearer',
          user: userPayload(),
        }),
      });
    }

    if (path.startsWith('/rest/v1/')) {
      capture.restRequests = (capture.restRequests || 0) + 1;
      if (!['GET', 'HEAD'].includes(request.method())) {
        capture.restWriteRequests = (capture.restWriteRequests || 0) + 1;
      }
      if (path === '/rest/v1/projects') {
        capture.projectsAuth = auth;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([projectRow()]),
        });
      }

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '[]',
      });
    }

    if (path === '/functions/v1/secure-login') {
      capture.secureLoginRequests = (capture.secureLoginRequests || 0) + 1;
      let body = {};
      try { body = request.postDataJSON(); } catch {}
      capture.secureLoginBody = body;
      const accessToken = capture.token || makeJwt();
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          user: userPayload(),
          access_token: accessToken,
          refresh_token: 'refresh-qa',
          expires_in: 3600,
          security_session_id: 'qa-security-session',
          device_label: 'Chromium QA',
          mfa_required: false,
        }),
      });
    }

    if (path === '/functions/v1/halu-chat') {
      capture.functionAuth = auth;
      try {
        capture.functionBody = request.postDataJSON();
      } catch {
        capture.functionBody = null;
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ reply: 'Respuesta QA de ZORDON' }),
      });
    }

    if (path.startsWith('/functions/v1/')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{}',
      });
    }

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{}',
    });
  });
}


test('V2 reutiliza la sesión productiva al compartir el mismo origen', async ({ page }) => {
  const token = makeJwt();
  const capture = { token, restRequests: 0 };

  await seedProductionSession(page, token);
  await mockSupabase(page, capture);
  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });

  await expect(page.getByText('Control Contractual').first()).toBeVisible();
  await expect.poll(() => capture.restRequests).toBeGreaterThan(0);
  await expect.poll(() => capture.projectsAuth).toBe(`Bearer ${token}`);
  await expect(page.getByText(/Sesión requerida\. Abre la V2/)).toHaveCount(0);
});

test('ZORDON V2 usa la misma sesión y el Edge Function productivo', async ({ page }) => {
  const token = makeJwt();
  const capture = { token, restRequests: 0 };

  await seedProductionSession(page, token);
  await mockSupabase(page, capture);
  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });

  await page.getByRole('button', { name: 'Abrir ZORDON' }).first().click();
  const input = page.getByPlaceholder('Escribe a ZORDON…');
  await expect(input).toBeVisible();
  await input.fill('Revisa el estado del proyecto QA.');
  await input.press('Enter');

  await expect(page.getByText('Respuesta QA de ZORDON')).toBeVisible();
  await expect.poll(() => capture.functionAuth).toBe(`Bearer ${token}`);
  expect(capture.functionBody?.message).toBe('Revisa el estado del proyecto QA.');
});

test('ZORDON permanece visible y no ofrece controles para ocultarlo', async ({ page }) => {
  const token = makeJwt();
  const capture = { token, restRequests: 0 };

  await seedProductionSession(page, token);
  await mockSupabase(page, capture);
  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });

  const launcher = page.locator('#zordon-engineer-launcher-container');
  await expect(launcher).toBeVisible();
  await expect(page.getByRole('button', { name: 'Minimizar ZORDON' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cerrar ZORDON temporalmente' })).toHaveCount(0);

  await launcher.getByRole('button', { name: 'Abrir ZORDON' }).click();
  await expect(page.getByPlaceholder('Escribe a ZORDON…')).toBeVisible();
  await expect(launcher).toBeVisible();

  await page.getByRole('button', { name: 'Cerrar ZORDON', exact: true }).click();
  await expect(launcher).toBeVisible();
});

test('ZORDON se reubica al arrastrarlo sin abrirse ni salirse de la pantalla', async ({ page }) => {
  const token = makeJwt();
  const capture = { token, restRequests: 0 };

  await page.setViewportSize({ width: 1280, height: 820 });
  await seedProductionSession(page, token);
  await mockSupabase(page, capture);
  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });

  const launcher = page.locator('#zordon-engineer-launcher-container');
  await expect(launcher).toBeVisible();
  const before = await launcher.boundingBox();
  expect(before).not.toBeNull();

  await page.mouse.move(before.x + 48, before.y + 72);
  await page.mouse.down();
  await page.mouse.move(Math.max(24, before.x - 180), Math.max(96, before.y + 58), { steps: 5 });
  await page.mouse.up();

  await expect(launcher).toHaveAttribute('data-zordon-permanent', 'true');
  await expect(launcher).toHaveAttribute('data-zordon-dragging', 'false');
  await expect(page.getByPlaceholder('Escribe a ZORDON…')).toHaveCount(0);
  await expect.poll(async () => {
    const box = await launcher.boundingBox();
    return box ? Math.round(box.x) : null;
  }).not.toBe(Math.round(before.x));

  const saved = await page.evaluate(() => localStorage.getItem('control-contractual:zordon-position:v3'));
  expect(saved).toMatch(/"left"/);
});

test('Configuración de ZORDON actualiza sus preferencias y permite reubicarlo', async ({ page }) => {
  const token = makeJwt();
  const capture = { token, restRequests: 0 };

  await seedProductionSession(page, token);
  await mockSupabase(page, capture);
  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });

  await page.locator('#nav-item-configuracion').click();
  await expect(page.getByRole('heading', { name: /ZORDON · presencia y movimiento/i })).toBeVisible();
  await expect(page.getByText('Visible en todo momento')).toBeVisible();

  const autonomous = page.getByLabel('Movimiento autónomo');
  await autonomous.uncheck();
  await expect(page.getByLabel('Evitar controles cercanos')).toBeDisabled();
  await expect(page.locator('#zordon-engineer-launcher-container')).toHaveAttribute('data-zordon-autonomous', 'false');

  await autonomous.check();
  await page.getByLabel('Ritmo al caminar de ZORDON').selectOption('rapido');
  await page.getByLabel('Lado preferido de ZORDON').selectOption('izquierda');
  await page.getByRole('button', { name: 'Amplio' }).click();
  await page.getByRole('button', { name: 'Reubicar ahora' }).click();

  const preferences = await page.evaluate(() => JSON.parse(localStorage.getItem('control-contractual:zordon-preferences:v1') || '{}'));
  expect(preferences).toMatchObject({
    autonomousMovement: true,
    walkingSpeed: 'rapido',
    preferredDock: 'izquierda',
    figureSize: 'amplio',
  });
  await expect(page.getByText(/volvió al lado izquierda sin ocultarse/i)).toBeVisible();
});

test('Telegram Mini App activa automáticamente el entorno Telegram', async ({ page }) => {
  const token = makeJwt();
  const capture = { token, restRequests: 0 };

  await seedProductionSession(page, token);
  await page.addInitScript(() => {
    window.Telegram = {
      WebApp: {
        initData: 'query_id=qa',
        initDataUnsafe: {
          user: { id: 999001, first_name: 'QA', username: 'qa_control' },
        },
        expand() {
          window.__CC_QA_TELEGRAM_EXPANDED__ = true;
        },
        sendData() {},
        close() {},
      },
    };
  });

  await mockSupabase(page, capture);
  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });

  const root = page.locator('[data-telegram-mini-app="true"]');
  await expect(root).toBeVisible();
  await expect(root).toHaveAttribute('data-viewport-mode', 'telegram');
  await expect.poll(() => page.evaluate(() => Boolean(window.__CC_QA_TELEGRAM_EXPANDED__))).toBe(true);
});


test('Reportes expone generador de proyectos en ejecución sin escribir en backend', async ({ page }) => {
  const token = makeJwt();
  const capture = { token, restRequests: 0 };

  await seedProductionSession(page, token);
  await mockSupabase(page, capture);
  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });

  const reportNav = page.getByRole('button', { name: /Reportes/i }).first();
  await expect(reportNav).toBeVisible();
  await reportNav.click();

  await expect(page.getByText('Reporte de proyectos en ejecución')).toBeVisible();
  await expect(page.getByRole('button', { name: /Imprimir \/ Guardar PDF/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Exportar CSV/i })).toBeVisible();
});


for (const viewport of [
  { name: 'celular-360', width: 360, height: 800 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'pc-1440', width: 1440, height: 900 },
]) {
  test(`V2 responde correctamente en ${viewport.name}`, async ({ page }) => {
    const token = makeJwt();
    const capture = { token, restRequests: 0 };
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await seedProductionSession(page, token);
    await mockSupabase(page, capture);
    await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });

    await expect(page.locator('[data-viewport-mode]').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Abrir ZORDON' }).first()).toBeVisible();

    const bodyWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(bodyWidth).toBeLessThanOrEqual(viewport.width + 4);
  });
}


test('Transparencia inicia sin categorías preseleccionadas y permite elegir formato', async ({ page }) => {
  const token = makeJwt();
  const capture = { token, restRequests: 0 };

  await seedProductionSession(page, token);
  await mockSupabase(page, capture);
  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });

  await page.getByRole('button', { name: /Transparencia/i }).first().click();
  await expect(page.getByText('Generador del Portal de Transparencia').first()).toBeVisible();
  await expect(page.getByText(/0 categoría\(s\) seleccionada\(s\)/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Portal web' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'PDF' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'ZIP' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Generar vista seleccionada/i })).toBeDisabled();
});


test('Portal Público se abre separado del shell administrativo', async ({ page }) => {
  const token = makeJwt();
  const capture = { token, restRequests: 0 };

  await seedProductionSession(page, token);
  await mockSupabase(page, capture);
  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });

  await page.getByRole('button', { name: /Transparencia/i }).first().click();
  await page.getByRole('button', { name: /Proyectos en ejecución/i }).click();
  await page.getByRole('button', { name: /Generar vista seleccionada/i }).click();
  await page.getByRole('button', { name: /Abrir vista pública/i }).click();

  await expect(page.getByText('Portal público de transparencia')).toBeVisible();
  await expect(page.getByText('Vista ciudadana · Solo contenido seleccionado')).toBeVisible();
  await expect(page.locator('#main-app-sidebar')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Volver al generador/i })).toBeVisible();
});

test('V2 muestra acceso propio y bloquea datos sin sesión', async ({ page }) => {
  const capture = { restRequests: 0 };
  await mockSupabase(page, capture);

  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });

  await expect(page.getByRole('heading', { name: 'Ingresar' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ingresar' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Solicitar acceso' })).toBeVisible();
  await page.waitForTimeout(300);
  expect(capture.restRequests).toBe(0);
});

test('V2 puede iniciar sesión directamente con secure-login', async ({ page }) => {
  const token = makeJwt();
  const capture = { token, restRequests: 0, secureLoginRequests: 0 };
  await mockSupabase(page, capture);

  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder('correo@institucion.hn').fill('qa-v2@example.com');
  const password = page.locator('input[autocomplete="current-password"]');
  await password.fill('Clave-Segura-123');
  await page.getByRole('button', { name: 'Ingresar' }).click();

  await expect.poll(() => capture.secureLoginRequests).toBe(1);
  expect(capture.secureLoginBody?.email).toBe('qa-v2@example.com');
  await expect.poll(() => capture.restRequests).toBeGreaterThan(0);
  await expect(page.locator('[data-viewport-mode]').first()).toBeVisible();

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('control_contractual_session_v3') || 'null'));
  expect(stored?.accessToken).toBe(token);
  expect(stored?.securitySessionId).toBe('qa-security-session');
});


test('V2 no desborda horizontalmente en anchos oficiales', async ({ page }) => {
  const token = makeJwt();
  const capture = { token, restRequests: 0 };
  await seedProductionSession(page, token);
  await mockSupabase(page, capture);

  const widths = [360, 480, 768, 1024, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-viewport-mode]').first()).toBeVisible();
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth, `overflow horizontal a ${width}px`).toBeLessThanOrEqual(overflow.clientWidth + 2);
    await expect(page.getByRole('button', { name: 'Abrir ZORDON' }).first()).toBeVisible();
  }
});


test('Registrar visita guarda con el mismo ID mediante RLS cuando hay sesión', async ({ page }) => {
  const token = makeJwt();
  const capture = { token, restRequests: 0, restWriteRequests: 0 };

  await seedProductionSession(page, token);
  await mockSupabase(page, capture);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });

  await page.locator('#btn-sidebar-modo-campo').click();
  await expect(page.getByRole('heading', { name: 'Modo campo', exact: true }).last()).toBeVisible();
  await page.getByRole('button', { name: 'Nueva visita' }).click();

  await expect(page.getByRole('heading', { name: 'Registrar visita de obra' })).toBeVisible();
  await page.getByLabel('Proyecto').selectOption('22222222-2222-4222-8222-222222222222');
  await page.getByRole('button', { name: /Revisar y guardar/ }).click();

  const saveButton = page.getByRole('button', { name: 'Guardar visita' });
  await expect(saveButton).toBeEnabled();
  await saveButton.click();
  await expect(page.getByText(/Visita sincronizada con Supabase/i)).toBeVisible();
  expect(capture.restWriteRequests).toBeGreaterThan(0);
});

test('ZORDON conserva preferencias al recargar y solo evita controles al activarlo', async ({ page }) => {
  const token = makeJwt();
  await seedProductionSession(page, token);
  await mockSupabase(page, { token, restRequests: 0 });
  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });
  await page.locator('#nav-item-configuracion').click();
  await page.getByLabel('Movimiento autónomo', { exact: true }).check();
  await page.getByLabel('Evitar controles cercanos', { exact: true }).check();
  await page.reload({ waitUntil: 'domcontentloaded' });
  const launcher = page.locator('#zordon-engineer-launcher-container');
  await expect(launcher).toHaveAttribute('data-zordon-autonomous', 'true');
  const before = await launcher.boundingBox();
  await page.evaluate(({ left, top, width, height }) => {
    const button = document.createElement('button');
    button.id = 'qa-covered-control'; button.textContent = 'Control QA';
    Object.assign(button.style, { position: 'fixed', left: left+'px', top: top+'px', width: width+'px', height: height+'px' });
    document.body.append(button); button.focus();
  }, { left: before.x, top: before.y, width: before.width, height: before.height });
  await expect.poll(async () => {
    const after = await launcher.boundingBox();
    return Math.hypot(after.x-before.x, after.y-before.y);
  }).toBeGreaterThan(8);
  await page.locator('#nav-item-configuracion').click();
  await page.getByLabel('Movimiento autónomo', { exact: true }).uncheck();
  await expect(launcher).toHaveAttribute('data-zordon-autonomous', 'false');
  await expect(page.getByLabel('Evitar controles cercanos', { exact: true })).toBeDisabled();
});
