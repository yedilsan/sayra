"""Russian: pronunciations from stressed spelling, and scoring against ZIPA symbols."""

from pathlib import Path

import numpy as np
import pytest

from sayra_phones.align import align
from sayra_phones.analyzer import analyze
from sayra_phones.languages.ru import Russian, parse_line, ru_g2p
from sayra_phones.phones import merge_tokens

SILENCE = np.zeros(16000, dtype=np.float32)
REFERENCE = Path(__file__).resolve().parent / "data" / "ru_charsiu_reference.tsv"


class Fake:
    name = "fake"

    def __init__(self, ipa: str):
        self.tokens = ["▁"] + [ch for ch in ipa if ch != " "]

    def recognize(self, samples):
        return self.tokens


@pytest.fixture(scope="module")
def ru():
    return Russian()


def phones(marked):
    return "".join(ru_g2p(marked)[0])


@pytest.mark.parametrize(
    "marked, ipa",
    [
        ("ракЕта", "rɐkʲetə"),
        ("молокО", "məlɐko"),  # reduction: о before stress = ɐ, further away = ə
        ("дуб", "dup"),  # final devoicing
        ("лОдка", "lotkə"),  # voicing assimilation
        ("автОбус", "ɐftobʊs"),
        ("мЯч", "mʲatɕ"),
        ("рЫба", "rɨbə"),
        ("жИраф", "ʐɨrəf"),  # жи = жы
        ("есть", "jesʲtʲ"),  # е at the start is й + е; с before soft т is soft
        ("учИться", "ʊtɕitsə"),  # -ться = ц
        ("идтИ", "ɪtʲi"),  # two т in a row are one sound
        ("зАяц", "zajɪts"),
        ("кУхня", "kuxnʲə"),
    ],
)
def test_rules(marked, ipa):
    assert phones(marked) == ipa


def test_letters_spell_the_word():
    phones_, letters = ru_g2p("пЯтница")
    assert letters == ["п", "я", "т", "н", "и", "ц", "а"]
    assert len(phones_) == len(letters)
    phones_, letters = ru_g2p("ёж")
    assert phones_ == ["j", "o", "ʂ"] and letters == ["ё", "", "ж"]


def test_unknown_stress_is_an_error():
    with pytest.raises(ValueError):
        ru_g2p("ракета")


def test_hand_written_line_with_variants():
    word, variants = parse_line("что\tч=ʂ т=t о=o | ч=ʂ т=t о=ə")
    assert word == "что"
    assert [p for p, _ in variants] == [["ʂ", "t", "o"], ["ʂ", "t", "ə"]]


def test_every_app_word_is_in_the_lexicon(ru):
    assert ru.lexicon_size >= 150
    for word in ["мама", "ракета", "лампа", "ботинок", "пожалуйста", "что", "солнце", "сегодня"]:
        assert ru.lookup(word) is not None, word


def test_words_without_known_stress_are_not_guessed(ru):
    assert ru.lookup("абракадабра") is None
    assert ru.lookup("кот") is not None  # one vowel: stress is certain


def test_stress_mark_in_card_text_reads_an_unlisted_word(ru):
    # An admin can add a card such as «бараба́н»: the mark (U+0301) gives the stress.
    assert ru.lookup("барабан") is None
    entry = ru.lookup("Бараба\u0301н")
    assert entry is not None
    assert (entry.phones, entry.letters) == ru_g2p("барабАн")
    assert ru.lookup("ба\u0301раба\u0301н") is None  # two marks: stress unclear


def test_listed_word_with_stress_mark_uses_the_lexicon(ru):
    assert ru.lookup("молоко\u0301").phones == ru.lookup("молоко").phones


def test_charsiu_reference_scores_all_correct(ru):
    """Each word as ZIPA's training dictionary writes it must count as said right."""
    lines = [ln for ln in REFERENCE.read_text(encoding="utf-8").splitlines() if ln and not ln.startswith("#")]
    assert len(lines) == ru.lexicon_size
    failures = []
    for line in lines:
        word, _, refs = line.partition("\t")
        good = False
        for ref in refs.split(" | "):
            for entry in ru.pronunciations(word):
                if all(a.status == "correct" for a in align(ru, entry.phones, merge_tokens(list(ref)))):
                    good = True
        if not good:
            failures.append(word)
    assert failures == []


def run(ru, word, ipa, target=None):
    return analyze(ru, Fake(ipa), SILENCE, word, target=target).to_dict()


def test_correct_word_with_soft_and_hard_mixed_up(ru):
    # Hard л for soft ль and the other way round is not called a mistake.
    out = run(ru, "хлеб", "xlep")
    assert out["isCorrect"] and out["score"] == 100.0
    assert "Отлично" in out["feedback"]


def test_r_as_l_is_a_mistake_with_russian_feedback(ru):
    out = run(ru, "рыба", "lɨbə")
    assert not out["isCorrect"]
    assert out["errors"][0]["expected"] == "r"
    assert out["feedback"] == "Хорошая попытка! Звук «р» прозвучал как «л»."
    assert "язык" in out["tips"]


def test_throaty_r_is_a_mistake(ru):
    out = run(ru, "рыба", "ʁɨbə")
    assert "горловое р" in out["feedback"]


def test_expected_items_carry_letters(ru):
    out = run(ru, "ракета", "rakʲetə")
    assert [e["letters"] for e in out["expected"]] == ["р", "а", "к", "е", "т", "а"]


def test_reduced_vowels_are_loose(ru):
    # молоко said "as written" (o o o) is fine: unstressed vowels are not judged strictly.
    assert run(ru, "молоко", "moloko")["isCorrect"]


def test_ts_heard_as_two_symbols(ru):
    assert run(ru, "заяц", "zajɪts")["isCorrect"]


def test_best_variant_is_chosen(ru):
    out = run(ru, "что", "ʂtə")
    assert out["isCorrect"]


def test_practice_sound_in_a_word(ru):
    out = run(ru, "ракета", "lakʲetə", target="р")
    assert out["score"] == 0.0
    assert out["feedback"] == "Хорошая попытка! В слове «ракета» звук «р» прозвучал как «л»."
    # practising р also checks рь
    assert run(ru, "три", "trʲi", target="р")["score"] == 100.0
    assert run(ru, "три", "tri", target="р")["score"] == 100.0


def test_single_sound(ru):
    out = run(ru, "ш", "ʂ")
    assert out["isCorrect"]
    out = run(ru, "ш", "s")
    assert not out["isCorrect"]
    assert "«ш»" in out["feedback"] and "«с»" in out["feedback"]


def test_not_heard_message(ru):
    out = run(ru, "рыба", "")
    assert out["feedback"].startswith("Не получилось расслышать")


def test_hard_ch_and_reduced_o_as_ɤ_are_fine(ru):
    # From a real recording of «хочу»: ZIPA heard /x ɤ ʈ ʂ u/.
    out = run(ru, "хочу", "xɤʈʂu")
    assert out["isCorrect"] and out["score"] == 100.0


def test_a_long_run_of_other_sounds_is_another_word(ru):
    # From a real recording: asked «кубики», ZIPA heard /h i t o r ɑ s/.
    out = run(ru, "кубики", "hitorɑs")
    assert not out["isCorrect"] and out["score"] < 30
    assert out["feedback"] == "Похоже, прозвучало другое слово. Скажи «кубики»."


def test_soft_consonant_heard_as_hard_plus_j(ru):
    # From a real recording of «кухня»: ZIPA heard /k u x n j a/.
    out = run(ru, "кухня", "kuxnja")
    assert out["isCorrect"] and out["score"] == 100.0


def test_s_as_sh_is_kept_even_when_zipa_was_a_little_unsure(ru):
    # «скучно» said as «щкушно» (real recording): ZIPA heard ʃ, gave с about 5 %. The
    # general 1 % threshold would forgive that; a с/ш swap must still be reported.
    from test_confidence import FakeDecoder, frames

    rows = [{}, {"ʃ": 0.9, "s": 0.05}, {}, {"k": 0.9}, {"u": 0.9}, {}, {"ʂ": 0.9}, {"n": 0.9}, {"ə": 0.9}, {}]
    out = analyze(ru, FakeDecoder(frames(*rows)), SILENCE, "скучно", error_threshold=0.01)
    assert [e["heard"] for e in out.errors] == ["ʃ"]
    assert out.feedback.startswith("Хорошая попытка! Звук «с» прозвучал как «ш»")
    # Really torn (с 40 %): forgiven as before.
    rows[1] = {"ʃ": 0.5, "s": 0.4}
    out = analyze(ru, FakeDecoder(frames(*rows)), SILENCE, "скучно", error_threshold=0.01)
    assert out.is_correct


def test_kazakh_q_in_a_russian_word_is_named(ru):
    out = run(ru, "пока", "pæqa")
    assert out["feedback"] == "Хорошая попытка! Звук «к» прозвучал как «қ»."


def test_stressed_vowel_swap_is_kept(ru):
    # «стол» said as «стул» (real log: heard /s t u l/, scored 100). A stressed vowel
    # said as another one changes the word, so a little doubt does not forgive it.
    from test_confidence import FakeDecoder, frames

    rows = [{}, {"s": 0.9}, {"t": 0.9}, {"u": 0.85, "o": 0.1}, {"l": 0.9}, {}]
    out = analyze(ru, FakeDecoder(frames(*rows)), SILENCE, "стол", error_threshold=0.01)
    assert [e["heard"] for e in out.errors] == ["u"]
    assert out.feedback.startswith("Хорошая попытка! Звук «о» прозвучал как «у»")
    # Really torn (о 40 %): forgiven.
    rows[3] = {"u": 0.5, "o": 0.4}
    out = analyze(ru, FakeDecoder(frames(*rows)), SILENCE, "стол", error_threshold=0.01)
    assert out.is_correct


def test_unstressed_vowel_stays_loose(ru):
    # молоко̀: the unstressed о is still fine as а.
    assert run(ru, "молоко", "malako")["isCorrect"]


def test_feedback_shows_the_word_without_its_stress_mark(ru):
    # "Sounds" practice sends «ры́ба» so the rules can read it; the child sees «рыба».
    out = run(ru, "ры\u0301ба", "lɨbə", target="р")
    assert out["feedback"] == "Хорошая попытка! В слове «рыба» звук «р» прозвучал как «л»."
