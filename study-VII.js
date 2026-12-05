/**
 * Class VII Study Room - OAV Mantra
 */
let _bootRetries = 0;
function bootStudyRoom() {
    const engine = window.studyEngine || (typeof studyEngine !== 'undefined' ? studyEngine : null);
    if (engine && typeof engine.init === 'function') {
        engine.init("VII");
    } else if (_bootRetries < 100) {
        _bootRetries++;
        setTimeout(bootStudyRoom, 50);
    }
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootStudyRoom);
} else {
    bootStudyRoom();
}
