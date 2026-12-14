import { PLAYWRIGHT_MSW_SCOPE_COOKIE } from '@/app/api/rekrutteringstreff/mswScope';
import { gotoApp, låsKlokke } from '@/tests/gotoApp';
import { slåPåMørkModus } from '@/tests/mørkModus';
import { tilgjengelighetstest } from '@navikt/toi-next-frontend/a11y';
import { expect, Page, test } from '@playwright/test';

test.use({ storageState: 'tests/.auth/arbeigsgiverrettet.json' });

async function gåTilJobbsøkereFane(page: Page) {
  await gotoApp(page, '/rekrutteringstreff/publisert');
  await page.getByRole('tab', { name: /Jobbsøkere/ }).click();
}

test('Kan sette, filtrere på og endre ventelistestatus', async ({
  page,
  context,
}, testInfo) => {
  await context.addCookies([
    {
      name: PLAYWRIGHT_MSW_SCOPE_COOKIE,
      value: `${testInfo.testId}-${testInfo.retry}`,
      domain: 'localhost',
      path: '/',
    },
  ]);
  await gåTilJobbsøkereFane(page);

  const mariusRad = page
    .getByRole('listitem')
    .filter({ hasText: 'Etternavn01, Marius' });
  const endreStatus = mariusRad.getByRole('button', {
    name: 'Endre aktuell for treff-status',
  });
  await endreStatus.click();
  await page
    .getByRole('menuitem', { name: 'På venteliste', exact: true })
    .click();
  await expect(
    mariusRad.getByText('På venteliste', { exact: true }),
  ).toBeVisible();

  await page.reload();
  await expect(
    mariusRad.getByText('På venteliste', { exact: true }),
  ).toBeVisible();

  const internStatusFilter = page
    .getByRole('button', { name: 'Intern status', exact: true })
    .and(page.locator('[aria-haspopup="dialog"]'));
  await internStatusFilter.click();
  await page
    .getByRole('checkbox', { name: 'På venteliste (1)', exact: true })
    .check();
  await page.keyboard.press('Escape');

  await expect(page).toHaveURL(/aktuellForTreffStatus=VENTELISTE/);
  await expect(
    page.getByRole('checkbox', { name: /Velg kandidat/ }),
  ).toHaveCount(1);
  await expect(mariusRad).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'På venteliste slett', exact: true }),
  ).toBeVisible();

  await page.reload();
  await expect(
    page.getByRole('checkbox', { name: /Velg kandidat/ }),
  ).toHaveCount(1);
  await expect(
    mariusRad.getByText('På venteliste', { exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'På venteliste slett', exact: true })
    .click();

  await endreStatus.click();
  await page.getByRole('menuitem', { name: 'Aktuell', exact: true }).click();
  await expect(mariusRad.getByText('Aktuell', { exact: true })).toBeVisible();
  await expect(
    mariusRad.getByText('På venteliste', { exact: true }),
  ).toHaveCount(0);
});

test.describe('Jobbsøkere-fane for publisert treff - visning og søk', () => {
  test.beforeEach(async ({ page }) => {
    // Menyhandlingene forutsetter at treffets sluttidspunkt ikke er passert.
    await låsKlokke(page, new Date('2026-01-01T08:00:00Z'));
    await gåTilJobbsøkereFane(page);
  });

  test('Viser jobbsøkere i listen', async ({ page }) => {
    await expect(page.getByText('Etternavn01, Marius').first()).toBeVisible();
    await expect(page.getByText('Etternavn04, Håkon').first()).toBeVisible();
    await expect(page.getByText('Etternavn05, Jonathan').first()).toBeVisible();
  });

  test('Viser statustagg for jobbsøkere', async ({ page }) => {
    const jobbsøkerliste = page.locator('ul');
    await expect(jobbsøkerliste.getByText('Lagt til').first()).toBeVisible();
  });

  test('Viser "Legg til jobbsøker"-knapp med valg', async ({ page }) => {
    const knapp = page.getByRole('button', { name: 'Legg til jobbsøker' });
    await expect(knapp).toBeVisible();

    await knapp.click();

    await expect(
      page.getByRole('menuitem', { name: 'Finn jobbsøker' }),
    ).toBeVisible();
    await expect(
      page.getByRole('menuitem', { name: 'Legg til via fødselsnummer' }),
    ).toBeVisible();
  });

  test('Kan åpne "Legg til via fødselsnummer"-dialog fra menyen', async ({
    page,
  }) => {
    await page.getByRole('button', { name: 'Legg til jobbsøker' }).click();
    await page
      .getByRole('menuitem', { name: 'Legg til via fødselsnummer' })
      .click();

    await expect(
      page.getByRole('textbox', { name: 'Fødselsnummer på jobbsøker' }),
    ).toBeVisible();
  });

  test('Viser Inviter-knapp som er deaktivert uten valg', async ({ page }) => {
    const inviterKnapp = page.getByRole('button', {
      name: /Inviter \(0\)/,
    });
    await expect(inviterKnapp).toBeVisible();
    await expect(inviterKnapp).toBeDisabled();
  });

  test('Viser antall skjulte og slettede', async ({ page }) => {
    await expect(page.getByText('Skjulte:')).toBeVisible();
    await expect(page.getByText('Slettede:')).toBeVisible();
  });

  test('Viser lagt til av med navn på jobbsøkerkort', async ({ page }) => {
    await expect(
      page.getByText('M112233', { exact: false }).first(),
    ).toBeVisible();
  });

  tilgjengelighetstest(test, { utvidet: true, mørkModus: slåPåMørkModus });
});

test.describe('Jobbsøkere-fane for publisert treff - handlinger på enkeltjobbsøker', () => {
  test.beforeEach(async ({ page }) => {
    await gåTilJobbsøkereFane(page);
  });

  test('Viser Slett-knapp for jobbsøker med status LAGT_TIL', async ({
    page,
  }) => {
    const mariusRad = page
      .locator('li')
      .filter({ hasText: 'Etternavn01, Marius' });
    await mariusRad.getByRole('button', { name: 'Saksmeny' }).first().click();
    const slett = page.getByRole('menuitem', { name: 'Slett Slett' });
    await expect(slett).toBeVisible();
    await expect(slett).not.toHaveAttribute('aria-disabled');
  });

  test('Viser check boks for invitere jobbsøker med status LAGT_TIL', async ({
    page,
  }) => {
    const mariusRad = page
      .locator('li')
      .filter({ hasText: 'Etternavn01, Marius' });
    await expect(
      mariusRad.getByRole('checkbox', {
        name: 'Velg kandidat Etternavn01, Marius',
      }),
    ).toBeEnabled();
  });

  test('tillater intern status, men ikke invitasjon eller sletting av inviterte', async ({
    page,
  }) => {
    const håkonRad = page
      .locator('li')
      .filter({ hasText: 'Etternavn04, Håkon' });
    const håkon = håkonRad.getByRole('checkbox', {
      name: 'Velg kandidat Etternavn04, Håkon',
    });
    await håkon.check();

    await expect(
      page.getByRole('button', { name: 'Inviter (0)' }),
    ).toBeDisabled();
    await expect(
      page.getByRole('button', { name: 'Slett (0)' }),
    ).toBeDisabled();
    await expect(
      page.getByRole('button', { name: 'Endre intern status (1)' }),
    ).toBeEnabled();
  });

  test('Slett-knapp er deaktivert for jobbsøker som allerede er invitert', async ({
    page,
  }) => {
    const håkonRad = page
      .locator('li')
      .filter({ hasText: 'Etternavn04, Håkon' });
    await håkonRad.getByRole('button', { name: 'Saksmeny' }).first().click();
    const slett = page.getByRole('menuitem', { name: 'Slett Slett' });
    await expect(slett).toHaveAttribute('aria-disabled', 'true');
    await expect(slett).toHaveAccessibleDescription(
      /^Kan ikke slette jobbsøker som (er invitert|har møtt opp)$/,
    );
  });

  test('Slett-knapp er deaktivert for jobbsøker som har svart ja', async ({
    page,
  }) => {
    const jonathanRad = page
      .locator('li')
      .filter({ hasText: 'Etternavn05, Jonathan' });
    await jonathanRad.getByRole('button', { name: 'Saksmeny' }).first().click();
    const slett = page.getByRole('menuitem', { name: 'Slett Slett' });
    await expect(slett).toHaveAttribute('aria-disabled', 'true');
    await expect(slett).toHaveAccessibleDescription(
      /^Kan ikke slette jobbsøker som (er invitert|har møtt opp)$/,
    );
  });

  test('Klikk på Slett åpner modal uten å navigere vekk', async ({ page }) => {
    const mariusRad = page
      .locator('li')
      .filter({ hasText: 'Etternavn01, Marius' });

    await mariusRad.getByRole('button', { name: 'Saksmeny' }).first().click();
    await page.getByRole('menuitem', { name: 'Slett Slett' }).click();

    await expect(
      page.getByRole('heading', { name: 'Slett jobbsøker' }),
    ).toBeVisible();
    await expect(page.getByRole('tab', { name: /Jobbsøkere/ })).toBeVisible();
  });

  test('Klikk på Avbryt i slett-modal lukker modal uten å navigere vekk', async ({
    page,
  }) => {
    const mariusRad = page
      .locator('li')
      .filter({ hasText: 'Etternavn01, Marius' });

    await mariusRad.getByRole('button', { name: 'Saksmeny' }).first().click();
    page.getByText('Slett Slett').click();

    await expect(
      page.getByRole('heading', { name: 'Slett jobbsøker' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Avbryt' }).click();

    await expect(
      page.getByRole('heading', { name: 'Slett jobbsøker' }),
    ).not.toBeVisible();
    await expect(page.getByRole('tab', { name: /Jobbsøkere/ })).toBeVisible();
  });
});

test.describe('Jobbsøkere-fane for publisert treff - markering', () => {
  test.beforeEach(async ({ page }) => {
    await gåTilJobbsøkereFane(page);
  });

  test('Kan markere jobbsøker med checkbox', async ({ page }) => {
    const checkbox = page.getByRole('checkbox', {
      name: /Velg kandidat Etternavn01, Marius/,
    });
    await expect(checkbox).toBeVisible();
    await expect(checkbox).not.toBeChecked();

    await checkbox.check();

    await expect(checkbox).toBeChecked();
  });

  test('Kan fjerne markering fra jobbsøker', async ({ page }) => {
    const checkbox = page.getByRole('checkbox', {
      name: /Velg kandidat Etternavn01, Marius/,
    });
    await checkbox.check();
    await expect(checkbox).toBeChecked();

    await checkbox.uncheck();

    await expect(checkbox).not.toBeChecked();
  });

  test('Kan markere flere jobbsøkere og Inviter-knappen oppdateres', async ({
    page,
  }) => {
    await expect(
      page.getByRole('button', { name: 'Inviter (0)' }),
    ).toBeVisible();

    await page
      .getByRole('checkbox', { name: /Velg kandidat Etternavn01, Marius/ })
      .check();
    await expect(
      page.getByRole('button', { name: 'Inviter (1)' }),
    ).toBeVisible();

    await page
      .getByRole('checkbox', { name: /Velg kandidat Etternavn02, Emilie/ })
      .check();
    await expect(
      page.getByRole('button', { name: 'Inviter (2)' }),
    ).toBeVisible();

    await page
      .getByRole('checkbox', { name: /Velg kandidat Etternavn03, Oscar/ })
      .check();
    await expect(
      page.getByRole('button', { name: 'Inviter (3)' }),
    ).toBeVisible();
  });

  test('Viser felles markeringskontroll i stedet for Fjern markerte-knapp', async ({
    page,
  }) => {
    const markerAlle = page.getByRole('checkbox', {
      name: 'Marker alle på siden',
      exact: true,
    });
    await expect(markerAlle).toBeEnabled();
    await expect(markerAlle).not.toBeChecked();
    await expect(
      page.getByRole('button', { name: /Fjern markerte/ }),
    ).toHaveCount(0);
  });

  test('Fjern markerte tømmer alle markeringer', async ({ page }) => {
    const mariusCheckbox = page.getByRole('checkbox', {
      name: /Velg kandidat Etternavn01, Marius/,
    });
    const emilieCheckbox = page.getByRole('checkbox', {
      name: /Velg kandidat Etternavn02, Emilie/,
    });
    await mariusCheckbox.check();
    await emilieCheckbox.check();
    await expect(
      page.getByRole('button', { name: 'Inviter (2)' }),
    ).toBeVisible();

    await page
      .getByRole('checkbox', {
        name: 'Marker alle på siden (2 markert)',
        exact: true,
      })
      .check();
    await page.getByRole('checkbox', { name: /Fjern markerte/ }).uncheck();

    await expect(mariusCheckbox).not.toBeChecked();
    await expect(emilieCheckbox).not.toBeChecked();
    await expect(
      page.getByRole('checkbox', { name: /Velg kandidat/, checked: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Inviter (0)' }),
    ).toBeDisabled();
    await expect(
      page.getByRole('button', { name: /^\d+ markert$/ }),
    ).toHaveCount(0);
  });
});
