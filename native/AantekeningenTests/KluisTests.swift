import XCTest
@testable import Aantekeningen

final class KluisTests: XCTestCase {
    private var map: URL!
    private var kluis: Kluis!

    override func setUpWithError() throws {
        map = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        try FileManager.default.createDirectory(at: map, withIntermediateDirectories: true)
        kluis = Kluis(map: map)
    }
    override func tearDownWithError() throws {
        try FileManager.default.removeItem(at: map)
    }

    func testNieuwBestandInNieuweMapEnNooitOverschrijven() async throws {
        let pad = "1. Persoonlijk/6.💡ideeën/Idee.md"
        let bestaatNiet = try await kluis.lees(pad)
        XCTAssertNil(bestaatNiet)
        let eerste = try await kluis.schrijf(pad, tekst: "een\r\nregel é", oud: nil)
        XCTAssertTrue(eerste)
        let tweede = try await kluis.schrijf(pad, tekst: "twee", oud: nil)
        XCTAssertFalse(tweede)
        let inhoud = try await kluis.lees(pad)
        XCTAssertEqual(inhoud.map { Array($0.utf8) }, Array("een\r\nregel é".utf8))
    }

    func testWijzigenAlleenAlsHetBestandNogHetzelfdeIs() async throws {
        let bestand = map.appending(path: "dag.md")
        try Data("oud\n".utf8).write(to: bestand)
        let datum = Date(timeIntervalSince1970: 1_600_000_000)
        try FileManager.default.setAttributes([.creationDate: datum], ofItemAtPath: bestand.path)

        let mis = try await kluis.schrijf("dag.md", tekst: "x", oud: "iets anders\n")
        XCTAssertFalse(mis)
        let goed = try await kluis.schrijf("dag.md", tekst: "oud\nnieuw\n", oud: "oud\n")
        XCTAssertTrue(goed)
        XCTAssertEqual(try String(contentsOf: bestand, encoding: .utf8), "oud\nnieuw\n")
        // De aanmaakdatum blijft staan
        let na = try FileManager.default.attributesOfItem(atPath: bestand.path)[.creationDate] as? Date
        XCTAssertEqual(na, datum)
    }

    func testNietBuitenDeKluis() async {
        for pad in ["../buiten.md", "a/../../b.md", "", "/"] {
            do {
                _ = try await kluis.schrijf(pad, tekst: "x", oud: nil)
                XCTFail("\(pad) had geweigerd moeten worden")
            } catch {}
        }
    }

    func testAlleenEenKluisIsTeKiezen() throws {
        XCTAssertThrowsError(try Kluis.kies(map)) { XCTAssertTrue($0.localizedDescription.contains(".obsidian")) }
    }

    func testOpslag() throws {
        let opslag = Opslag(map: map.appending(path: "opslag"))
        XCTAssertEqual(opslag.alles(), [:])
        try opslag.zet("klad.notities", "[1]")
        try opslag.zet("klad.thema", "donker")
        try opslag.zet("klad.thema", nil)
        XCTAssertEqual(opslag.alles(), ["klad.notities": "[1]"])
        XCTAssertThrowsError(try opslag.zet("klad./../x", "x"))
        XCTAssertThrowsError(try opslag.zet("anders", "x"))
    }
}
