import allure
import pytest

@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    outcome = yield
    result = outcome.get_result()
    if result.when == "call" and result.failed and "page" in item.funcargs:
        page = item.funcargs["page"]
        if not page.is_closed():
            allure.attach(page.screenshot(full_page=True), "Failure", allure.attachment_type.PNG)

