import Testing
@testable import Dashtan

@Suite("Dashtan Test Suite", .serialized)
struct DashtanTests {
    @Test("App scaffold initialization")
    func appScaffoldInitialization() {
        let tab = ContentView.TabItem.calendar
        #expect(tab.rawValue == "calendar")
        #expect(tab.title == "تقویم")
    }
}
