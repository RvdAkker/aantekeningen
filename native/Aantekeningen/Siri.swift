import AppIntents

/// "Notitie toevoegen" voor Siri en de app Opdrachten: zet een notitie in de inbox zonder de app te openen.
struct NotitieToevoegen: AppIntent {
    static let title: LocalizedStringResource = "Notitie toevoegen"
    static let description: IntentDescription? = IntentDescription("Zet een notitie in de inbox van Aantekeningen, zonder de app te openen.")

    @Parameter(title: "Tekst", inputOptions: String.IntentInputOptions(multiline: true), requestValueDialog: "Wat wil je noteren?")
    var tekst: String

    static var parameterSummary: some ParameterSummary { Summary("Noteer \(\.$tekst)") }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let notitie = tekst.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !notitie.isEmpty else { throw $tekst.needsValueError("Wat wil je noteren?") }
        try Postvak.standaard.leg(notitie)
        return .result(dialog: "Genoteerd.")
    }
}

/// De zinnen die op iPhone en iPad meteen werken. Siri eist de naam van de app erin en laat vrije tekst in de zin zelf
/// niet toe; daarom vraagt hij daarna wat je wilt noteren. Op de Mac kent Siri deze zinnen niet: daar maak je in
/// Opdrachten een eigen opdracht met deze actie.
struct SiriZinnen: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: NotitieToevoegen(),
            phrases: [
                "Nieuwe notitie in \(.applicationName)",
                "Nieuwe notitie met \(.applicationName)",
                "Maak een notitie in \(.applicationName)",
                "Maak een notitie met \(.applicationName)",
                "Voeg een notitie toe aan \(.applicationName)",
                "Voeg een notitie toe in \(.applicationName)",
                "Voeg iets toe aan \(.applicationName)",
                "Noteer in \(.applicationName)",
                "Noteer iets in \(.applicationName)",
                "Zet in \(.applicationName)",
            ],
            shortTitle: "Notitie toevoegen",
            systemImageName: "square.and.pencil")
    }
}
