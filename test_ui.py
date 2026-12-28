"""End-to-end checks against the static files of the current revision."""
from pathlib import Path
from xml.etree import ElementTree
from zipfile import ZipFile

import allure
import pytest
from playwright.sync_api import expect, sync_playwright


@pytest.fixture(scope="session")
def browser():
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch()
        yield chromium
        chromium.close()



@pytest.fixture
def page(browser):
    context = browser.new_context(locale="ru-RU")
    try:
        page = context.new_page()
        page.goto(Path(__file__).with_name("index.html").resolve().as_uri())
        expect(page.locator("#results article").first).to_be_visible()
        yield page
    finally:
        context.close()


def plan(page, text):
    with allure.step("Составить план"):
        page.locator("#source").fill(text)
        page.locator("#run").click()


def status(page):
    return page.get_by_role("combobox", name="Статус TC-01", exact=True)


def save(page):
    page.get_by_role("button", name="Сохранить", exact=True).click()


@pytest.mark.parametrize("text", ["   ", "Требование\n" * 31], ids=["empty", "too-many"])
def test_invalid_input(page, text):
    before = page.locator("#count").inner_text()
    plan(page, text)
    expect(page.locator("#msg")).to_contain_text("от 1 до 30")
    expect(page.locator("#count")).to_have_text(before)


def test_boundaries(page):
    plan(page, "От 1 до 3")
    steps = page.locator("#results article strong")
    expect(steps).to_have_count(6)  # Intentional failure for deployment gate drill
    assert set(steps.all_text_contents()) == {f"Проверить значение {i}" for i in range(5)}


def test_manual_case_and_history(page):
    plan(page, "xyz")
    with allure.step("Добавить сценарий для требования без шаблона"):
        page.locator("#addCase").click()
        page.locator("#step").fill("Открыть каталог")
        page.locator("#expected").fill("Загружен список")
        page.locator("#pre").fill("Вход выполнен")
        page.locator("#data").fill("<demo>")
        save(page)
        expect(page.locator("#stats")).to_contain_text("1/1")
    with allure.step("Восстановить план после перезагрузки"):
        page.reload()
        page.locator("#recent").click()
        page.locator("[data-open='0']").click()
        card = page.locator("#results article")
        for text in ["TC-01 / R1", "Вход выполнен", "<demo>", "Загружен список"]:
            expect(card).to_contain_text(text)
        expect(card.locator("demo")).to_have_count(0)


@pytest.mark.parametrize("value", ["Заблокирован", "Пропущен"])
def test_reason_required(page, value):
    status(page).select_option(label=value)
    save(page)
    expect(page.locator("#reason")).to_be_focused()
    page.locator("#reason").fill("Нет стенда")
    save(page)
    expect(status(page)).to_have_value(value)
    expect(page.locator("#count")).to_contain_text("Проверено 0 из")
    status(page).select_option(label="Пройден")
    expect(page.locator("#count")).to_contain_text("Проверено 1 из")
    page.get_by_text("Журнал", exact=True).click()
    expect(page.locator("#results")).to_contain_text("Нет стенда")


def test_cancel_defect(page):
    status(page).select_option(label="Дефект")
    page.locator("#actual").fill("Черновик")
    page.locator("#close").click()
    expect(status(page)).to_have_value("Не проверен")
    expect(page.locator("#tabs")).to_contain_text("Дефекты (0)")


def test_defect_and_retest(page):
    with allure.step("Зарегистрировать дефект и проверить обязательные поля"):
        status(page).select_option(label="Дефект")
        page.locator("#actual").fill("Ошибка входа")
        save(page)
        expect(page.locator("#severity")).to_be_focused()
        page.locator("#severity").select_option("Major")
        page.locator("#priority").select_option("High")
        save(page)
        page.get_by_text("Дефекты (1)", exact=True).click()
        for text in ["Ошибка входа", "Major", "High"]:
            expect(page.locator("#results")).to_contain_text(text)
    with allure.step("Проверить архив после успешного ретеста"):
        page.get_by_text("Тест-кейсы", exact=True).click()
        status(page).select_option(label="Пройден")
        expect(page.locator("#tabs")).to_contain_text("Дефекты (0)")
        page.get_by_text("Журнал", exact=True).click()
        expect(page.locator("#results")).to_contain_text("Ошибка входа")


def test_excel_download(page):
    status(page).select_option(label="Пропущен")
    page.locator("#reason").fill("=1+1")
    save(page)
    with page.expect_download() as event:
        page.locator("#download").click()
    download = event.value
    assert download.suggested_filename == "QA-plan.xlsx"
    with ZipFile(download.path()) as book:
        sheets = ElementTree.fromstring(book.read("xl/workbook.xml")).findall(".//{*}sheet")
        assert len(sheets) == 6 and sheets[-1].get("name") == "Сводка"
        cases = ElementTree.fromstring(book.read("xl/worksheets/sheet1.xml"))
        assert "=1+1" in list(cases.itertext())
        assert not cases.findall(".//{*}f")
        summary = ElementTree.fromstring(book.read("xl/worksheets/sheet5.xml"))
        assert ["Пропущен", "1"] in [list(row.itertext()) for row in summary.findall(".//{*}row")]
