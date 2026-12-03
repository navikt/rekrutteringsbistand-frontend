import { expect, test } from './fixtures';

test.use({ storageState: 'tests/.auth/arbeigsgiverrettet.json' });

test.beforeEach(async ({ page, gotoApp }) => {
  await gotoApp();
  await page.getByRole('button', { name: 'Gi tilbakemelding' }).click();
});

test('krever tekst og et aktivt valg, og nullstiller ved gjenåpning', async ({
  page,
}) => {
  const tekstfelt = page.getByRole('textbox', { name: 'Tilbakemelding' });
  const medIdent = page.getByRole('radio', { name: 'Send med Nav-ident' });
  const anonymt = page.getByRole('radio', { name: 'Send anonymt' });
  const send = page.getByRole('button', { name: 'Send', exact: true });

  await expect(medIdent).not.toBeChecked();
  await expect(anonymt).not.toBeChecked();
  await tekstfelt.fill('En tilbakemelding');
  await expect(send).toBeDisabled();
  await medIdent.check();
  await expect(send).toBeEnabled();
  await tekstfelt.fill('   ');
  await expect(send).toBeDisabled();
  await page.getByRole('button', { name: 'Avbryt' }).click();
  await page.getByRole('button', { name: 'Gi tilbakemelding' }).click();
  await expect(tekstfelt).toHaveValue('');
  await expect(medIdent).not.toBeChecked();
  await expect(anonymt).not.toBeChecked();
  await tekstfelt.fill('En ny tilbakemelding');
  await expect(send).toBeDisabled();
});

for (const sendMedIdent of [true, false]) {
  test(`sender ${sendMedIdent ? 'med Nav-ident' : 'anonymt'} etter bytte av valg`, async ({
    page,
  }) => {
    await page.route('**/api/bruker/tilbakemeldinger', (route) =>
      route.fulfill({ status: 204 }),
    );
    const medIdent = page.getByRole('radio', { name: 'Send med Nav-ident' });
    const anonymt = page.getByRole('radio', { name: 'Send anonymt' });
    const samtykke = page.getByText('Jeg samtykker til', { exact: false });

    await page
      .getByRole('textbox', { name: 'Tilbakemelding' })
      .fill('  En tilbakemelding  ');
    await medIdent.check();
    await expect(samtykke).toBeVisible();
    await anonymt.check();
    await expect(samtykke).not.toBeVisible();
    if (sendMedIdent) {
      await medIdent.check();
      await expect(samtykke).toBeVisible();
    }

    const forespørsel = page.waitForRequest(
      (request) =>
        request.url().endsWith('/api/bruker/tilbakemeldinger') &&
        request.method() === 'POST',
    );
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    expect((await forespørsel).postDataJSON()).toEqual({
      tilbakemelding: 'En tilbakemelding',
      kategori: 'annet',
      navn: sendMedIdent ? 'TestIdent' : null,
    });
    await expect(page.getByText('Takk for tilbakemeldingen!')).toBeVisible();
    await expect(
      page.getByText('Takk for tilbakemeldingen!'),
    ).not.toBeVisible();
    await page.getByRole('button', { name: 'Gi tilbakemelding' }).click();
    await expect(medIdent).not.toBeChecked();
    await expect(anonymt).not.toBeChecked();
  });
}

test('beholder valget etter feil og lar brukeren prøve igjen', async ({
  page,
}) => {
  await page.route('**/api/bruker/tilbakemeldinger', (route) =>
    route.fulfill({ status: 400, json: { message: 'Kunne ikke sende' } }),
  );
  await page
    .getByRole('textbox', { name: 'Tilbakemelding' })
    .fill('En tilbakemelding');
  const anonymt = page.getByRole('radio', { name: 'Send anonymt' });
  await anonymt.check();
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('Kunne ikke sende. Prøv igjen.')).toBeVisible();
  await expect(anonymt).toBeChecked();

  await page.route('**/api/bruker/tilbakemeldinger', (route) =>
    route.fulfill({ status: 204 }),
  );
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('Takk for tilbakemeldingen!')).toBeVisible();
});
